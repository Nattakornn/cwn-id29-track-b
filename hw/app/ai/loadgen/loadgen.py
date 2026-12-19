"""SupportTriage track B. Run on the GPU host with aiohttp and AI_API_KEY.

  python ai/loadgen/loadgen.py --eval-val      # c3, then --eval-hidden
  python ai/loadgen/loadgen.py --config c1     # repeat for c2 and c3 after switching NGINX
  python ai/loadgen/loadgen.py --config failover
  python ai/loadgen/loadgen.py --summarize
  python ai/loadgen/loadgen.py --compute-metrics
  python ai/loadgen/loadgen.py --self-test

Failover stops the B10 port-8002 group at +30 s. After the 90 s window
and drain it restores both replicas via start_c3.sh c3. Use the same
environment (including ADAPTER_DIR) as for the initial serving command.
"""
from __future__ import annotations

import argparse
import asyncio
import csv
import hashlib
import json
import math
import os
from pathlib import Path
import re
import signal
import sys
import time
from datetime import datetime, timezone

AI = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(AI))
from common.metrics import compute_all, parse_answer_text
from common.prompt import MAX_TOKENS, TEMPERATURE, build_messages

TAG = "hw-29b-axq9g1"
NONCE = "axq9g1jdl41z"
URL = "http://127.0.0.1:8080/v1/chat/completions"
LEVELS = (1, 2, 4, 8, 16, 32, 64, 128, 256, 512)
CONFIGS = ("c1", "c2", "c3")
MODELS = ("baseline", "trained")
WARMUP = 10
MEASURE = 60
TIMEOUT = 60
SLO = {"ttft_p95_ms": 2000, "speed_p5_tps": 15.0, "error_rate_pct": 1}
RAW = "loadgen_raw.jsonl"


def utc(ms):
    return datetime.fromtimestamp(ms / 1000, timezone.utc).isoformat(
        timespec="milliseconds").replace("+00:00", "Z")


def millis(stamp):
    return round(datetime.fromisoformat(stamp.replace("Z", "+00:00")).timestamp() * 1000)


class Clock:
    """One UTC anchor per level. Use the same integer milliseconds as the evidence."""
    def __init__(self):
        self.origin = time.monotonic_ns()
        self.start = time.time_ns() // 1_000_000

    def now(self):
        return self.start + (time.monotonic_ns() - self.origin) // 1_000_000


def read_rows(path):
    with path.open(encoding="utf-8") as source:
        for line in source:
            if line.strip():
                yield json.loads(line)


def write_row(file, row):
    file.write(json.dumps(row, ensure_ascii=False, allow_nan=False, separators=(",", ":")) + "\n")


def hidden_items(folder):
    items = {}
    with (folder / "manifest.csv").open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            item = row["id"]
            if not item or Path(item).name != item or item in items:
                raise ValueError("Invalid or duplicate manifest id")
            data = (folder / f"{item}.txt").read_bytes()
            text = data.decode("utf-8").strip()
            if row["sha256"].lower() not in {hashlib.sha256(b).hexdigest()
                                             for b in (data, text.encode())}:
                raise ValueError(f"SHA-256 mismatch for {item}")
            items[item] = text
    if not items:
        raise ValueError("Empty manifest")
    order = sorted(items, key=lambda i: hashlib.sha256(f"{NONCE}:{i}".encode()).digest())
    return [(i, items[i]) for i in order]


def payload(text, model="trained"):
    return {"model": model, "messages": build_messages(text), "temperature": TEMPERATURE,
            "max_tokens": MAX_TOKENS, "stream": True, "stream_options": {"include_usage": True},
            "logprobs": True, "top_logprobs": 1}


async def stream(session, body, clock, start, capture=None):
    """One POST. Only evaluation retains generated content and token details."""
    import aiohttp

    status, first, count = 0, None, 0
    request_id = upstream = error = None
    started = done = False
    try:
        async with session.post(URL, json=body, allow_redirects=False) as response:
            status = response.status
            request_id = response.headers.get("X-Request-Id")
            upstream = response.headers.get("X-Upstream")
            if status != 200:
                error = f"http_{status}"
                await response.read()
            else:
                # aiohttp iterates complete lines even when TCP splits a UTF-8 token.
                async for line in response.content:
                    if not line.startswith(b"data:"):
                        continue
                    started = True
                    data = line[5:].strip()
                    if data == b"[DONE]":
                        done = True
                        break
                    event = json.loads(data)
                    if "error" in event:
                        error = "stream_error"
                        continue
                    usage = event.get("usage") or {}
                    tokens = usage.get("completion_tokens")
                    if type(tokens) is int and tokens >= 0:
                        count = tokens
                    if event.get("choices"):
                        choice = event["choices"][0]
                        piece = (choice.get("delta") or {}).get("content")
                        if piece and first is None:
                            first = clock.now()
                        if capture is not None:
                            if piece:
                                capture["pieces"].append(piece)
                            capture["tokens"].extend((choice.get("logprobs") or {}).get("content") or [])
    except asyncio.TimeoutError:
        status, error = 0, "timeout"
    except (aiohttp.ClientError, OSError) as exc:
        error = type(exc).__name__
    except (ValueError, AttributeError, TypeError, IndexError, KeyError):
        error = "invalid_sse"
    end = clock.now()
    if error is None:
        if not done:
            error = "missing_done"
        elif count < 2:
            error = "completion_tokens_lt_2"
        elif first is None:
            error = "empty_content"
    return {"tag": TAG, "request_id": request_id, "x_upstream": upstream, "status": status,
            "error": error, "t_start": utc(start), "t_first": utc(first) if first is not None else None,
            "t_end": utc(end), "completion_tokens": count, "stream_broken": started and not done,
            "ttft_ms": first - start if first is not None else None,
            "speed_tps": (count - 1) * 1000 / max(end - first, 1)
            if first is not None and count >= 2 else None}


def nearest_rank(values, q):
    return sorted(values)[math.ceil(q * len(values)) - 1] if values else None


class Level:
    def __init__(self, n, run):
        self.n, self.run = n, run
        self.requests = self.tokens = 0
        self.ttft, self.speed = [], []

    def add(self, row):
        start = millis(row["t_start"])
        age = start - millis(row["level_start"])
        if not WARMUP * 1000 <= age < (WARMUP + MEASURE) * 1000:
            return
        self.requests += 1
        count = row["completion_tokens"] or 0
        if (row["error"] is not None or row["status"] != 200 or row["stream_broken"]
                or count < 2 or not row["t_first"] or not row["t_end"]):
            return
        first, end = millis(row["t_first"]), millis(row["t_end"])
        self.ttft.append(first - start)
        self.speed.append((count - 1) * 1000 / max(end - first, 1))
        self.tokens += count

    def result(self):
        success = len(self.ttft)
        errors = self.requests - success
        p95, p5 = nearest_rank(self.ttft, .95), nearest_rank(self.speed, .05)
        passed = (success > 0 and p95 <= SLO["ttft_p95_ms"] and p5 >= SLO["speed_p5_tps"]
                  and errors * 100 < self.requests * SLO["error_rate_pct"])
        return {"n": self.n, "run": self.run, "requests": self.requests,
                "error_rate_pct": errors * 100 / self.requests if self.requests else None,
                "throughput_rps": success / MEASURE, "tokens_per_s": self.tokens / MEASURE,
                "ttft_p95_ms": p95, "speed_p5_tps": p5, "pass": passed}


def failover_counts(n):
    return {"n_users": n, **{f"{key}_{window}": 0 for key in ("errors", "stream_broken")
                            for window in ("0_30", "30_40", "40_90")}}


def count_failover(stats, row):
    origin = millis(row["level_start"])
    start = millis(row["t_start"]) - origin
    if not 0 <= start < 90000:
        return
    end = millis(row["t_end"]) - origin if row["t_end"] else math.inf
    if start < 30000 and end <= 30000:
        window = "0_30"
    else:
        window = "30_40" if start < 40000 else "40_90"
    if row["error"] is not None or row["stream_broken"] or row["status"] != 200 or (row["completion_tokens"] or 0) < 2:
        stats["errors_" + window] += 1
    if row["stream_broken"]:
        stats["stream_broken_" + window] += 1


def summarize(rows):
    """Rebuild from raw timestamps. Later runs remain in the log for audit."""
    levels, failover = {}, None
    for row in rows:
        if row["run"] != 1:
            continue
        config, n = row["config"], row["n"]
        if config == "failover":
            if failover is None:
                failover = failover_counts(n)
            count_failover(failover, row)
        else:
            if (config, n) not in levels:
                levels[config, n] = Level(n, 1)
            levels[config, n].add(row)
    result = {"slo": SLO}
    for config in CONFIGS:
        values = [levels[config, n].result() for n in LEVELS if (config, n) in levels]
        result[config] = {"levels": values, "capacity": max((v["n"] for v in values if v["pass"]), default=0)}
    if failover is not None:
        failover["pass"] = failover["errors_40_90"] == 0
        result["failover"] = failover
    return result


def save_summary(folder):
    result = summarize(read_rows(folder / RAW))
    (folder / "summary.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    return result


async def run_level(session, items, output, config, n, run, clock):
    level = Level(n, run)
    duration = 90 if config == "failover" else WARMUP + MEASURE
    stop = clock.start + duration * 1000
    metadata = dict(config=config, n=n, run=run, level_start=utc(clock.start))

    async def user_loop(user):
        j = 0
        while True:
            item, body = items[(user + j) % len(items)]
            start = clock.now()
            if start >= stop:
                return
            row = await stream(session, body, clock, start)
            row.update(metadata, user=user, item_id=item)
            write_row(output, row)
            if config != "failover":
                level.add(row)
            j += 1

    # Stop dispatching at the boundary. Drain all outstanding requests.
    await asyncio.gather(*(user_loop(u) for u in range(n)))
    return level.result()


async def benchmark(session, args):
    folder = args.results_dir / "serving"
    folder.mkdir(parents=True, exist_ok=True)
    raw = folder / RAW
    items = [(i, payload(text)) for i, text in hidden_items(args.hidden_dir)]
    config = args.config
    runs = {}
    if raw.exists():
        for row in read_rows(raw):
            if row["config"] == config:
                runs[row["n"]] = max(runs.get(row["n"], 0), row["run"])
    with raw.open("a", encoding="utf-8", buffering=1) as output:
        if config == "failover":
            if runs:
                raise SystemExit("Failover already recorded")
            c3 = summarize(read_rows(raw))["c3"]
            if not c3["levels"]:
                raise SystemExit("Measure c3 before failover")
            await failover(session, items, folder, output, max(1, c3["capacity"] // 2))
        else:
            failures = 0
            for n in LEVELS:
                run = runs.get(n, 0) + 1
                print(f"{config} n={n} run={run}", flush=True)
                result = await run_level(session, items, output, config, n, run, Clock())
                print(json.dumps(result), flush=True)
                failures = 0 if result["pass"] else failures + 1
                if failures == 2:
                    break
    save_summary(folder)


def replica_group():
    """Only signal the session leader started by B10 for the second replica."""
    pid = int(Path("/run/supporttriage/vllm_8002.pid").read_text().strip())
    if pid <= 1 or os.getsid(pid) != pid or os.getpgid(pid) != pid:
        raise RuntimeError("Invalid replica process group")
    argv = Path(f"/proc/{pid}/cmdline").read_bytes().split(b"\0")
    if (not any(Path(os.fsdecode(arg)).name == "vllm" for arg in argv)
            or b"serve" not in argv or b"--port" not in argv or argv[argv.index(b"--port") + 1] != b"8002"):
        raise RuntimeError("PID does not belong to vLLM on port 8002")
    return pid


async def failover(session, items, folder, output, n):
    pid = replica_group()
    timeline = folder / "failover_timeline.json"
    clock = Clock()
    event = {"tag": TAG, "n_users": n, "t0_utc": utc(clock.start), "stop_utc": None,
             "restart_utc": None, "stopped_upstreams": ["127.0.0.1:8002"]}

    def record():
        timeline.write_text(json.dumps(event, indent=2) + "\n", encoding="utf-8")

    async def stop_replica():
        await asyncio.sleep(max(0, 30 - (clock.now() - clock.start) / 1000))
        if replica_group() != pid:
            raise RuntimeError("Replica PID changed during measurement")
        os.killpg(pid, signal.SIGKILL)
        event["stop_utc"] = utc(clock.now())
        record()

    record()
    try:
        await asyncio.gather(run_level(session, items, output, "failover", n, 1, clock),
                             stop_replica())
    finally:
        if event["stop_utc"]:
            await asyncio.sleep(max(0, 90 - (clock.now() - clock.start) / 1000))
            env = os.environ.copy()
            env.setdefault("ADAPTER_DIR", str(folder.parent / "train" / "adapter"))
            process = await asyncio.create_subprocess_exec(
                "bash", str(AI / "serve" / "start_c3.sh"), "c3", env=env)
            if await process.wait() != 0:
                raise RuntimeError("Failed to restore c3")
            event["restart_utc"] = utc(clock.now())
            record()


def category_tokens(text, tokens):
    """Take the generated tokens overlapping the category value, excluding its quotes."""
    match = re.search(r'"category"\s*:\s*"((?:[^"\\]|\\.)*)"', text)
    if not match:
        return []
    left, right = (len(text[:pos].encode()) for pos in match.span(1))
    offset, selected = 0, []
    for token in tokens:
        value = token["token"]
        end = offset + len(token.get("bytes") or value.encode())
        if offset < right and end > left:
            selected.append({"token": value, "logprob": token["logprob"]})
        offset = end
        if offset >= right:
            break
    return selected


async def predict(session, clock, item, text, model, truth):
    capture = {"pieces": [], "tokens": []}
    body = payload(text, model)
    row = await stream(session, body, clock, clock.now(), capture)
    raw_text = "".join(capture["pieces"])
    logprobs = category_tokens(raw_text, capture["tokens"])
    raw = {"text": raw_text, "logprobs": logprobs, "completion_tokens": row["completion_tokens"]}
    answer = None
    if row["error"] is None:
        parsed = parse_answer_text(raw_text)
        if parsed is None:
            row["error"] = "invalid_answer"
        elif not logprobs:
            row["error"] = "missing_category_logprobs"
        else:
            logp = sum(t["logprob"] for t in logprobs)
            answer = {"category": parsed["category"], "intent": parsed["intent"],
                      "reply_len": len(parsed["reply"].strip()),
                      "conf_pct": math.floor(math.exp(min(0, logp)) * 100)}
    prediction = {key: row[key] for key in ("tag", "request_id", "x_upstream", "status", "error")}
    prediction.update(id=item, model=model, t_send=row["t_start"], t_recv=row["t_end"],
                      raw=raw, answer=answer)
    if truth is not None:
        prediction["truth"] = truth
    return prediction


async def evaluate_model(session, items, model, output):
    # Four consumers share one ordered iterator. Keep the file ordered even
    # when a later request completes first. No retries, including on timeout.
    queue = iter(enumerate(items))
    clock = Clock()
    pending = {}
    cursor = 0

    async def worker():
        nonlocal cursor
        for index, (item, text, truth) in queue:
            pending[index] = await predict(session, clock, item, text, model, truth)
            while cursor in pending:
                write_row(output, pending.pop(cursor))
                cursor += 1

    await asyncio.gather(*(worker() for _ in range(4)))


def validation_metrics(folder):
    groups = {model: [] for model in MODELS}
    for row in read_rows(folder / "val_predictions.jsonl"):
        groups[row["model"]].append({"truth_category": row["truth"]["category"],
                                     "truth_intent": row["truth"]["intent"], "answer": row["answer"]})
    if not groups["baseline"] or len(groups["baseline"]) != len(groups["trained"]):
        raise ValueError("Expected both validation rounds")
    metrics = {model: compute_all(rows) for model, rows in groups.items()}
    return metrics


def compare(folder):
    metrics = validation_metrics(folder)
    lines = ["## Validation", "", "| Model | M | macro_f1_category | acc_intent (%) | json_valid_pct (%) |",
             "|---|---:|---:|---:|---:|"]
    for model, m in metrics.items():
        lines.append(f"| {model} | {m['M']} | {m['macro_f1_category']:.3f} | "
                     f"{m['acc_intent']:.1f} | {m['json_valid_pct']:.1f} |")
    table = "\n".join(lines) + "\n"
    print(table)
    # Never overwrite analysis that has been added by hand.
    path = folder / "COMPARE.md"
    if not path.exists():
        path.write_text(table, encoding="utf-8")


async def evaluate(session, args):
    if args.eval_val:
        folder = args.results_dir / "train"
        items = []
        for row in read_rows(folder / "val.jsonl"):
            if int(row["id"]) % 10 != 8:
                raise ValueError("Unexpected non-validation id")
            target = json.loads(row["target"])
            truth = {"category": target["category"], "intent": target["intent"],
                     "reply_len": len(target["reply"].strip())}
            items.append((str(row["id"]), row["instruction"], truth))
        if not items or len({item[0] for item in items}) != len(items):
            raise ValueError("Empty or duplicate validation ids")
        with (folder / "val_predictions.jsonl").open("x", encoding="utf-8", buffering=1) as f:
            for model in MODELS:
                await evaluate_model(session, items, model, f)
        compare(folder)
    else:
        folder = args.results_dir / "quality"
        folder.mkdir(parents=True, exist_ok=True)
        items = [(i, text, None) for i, text in hidden_items(args.hidden_dir)]
        paths = [folder / "baseline_predictions.jsonl", folder / "predictions.jsonl"]
        if any(path.exists() for path in paths):
            raise SystemExit("Existing hidden predictions. Refusing to repeat requests.")
        (folder / "manifest.csv").write_bytes((args.hidden_dir / "manifest.csv").read_bytes())
        for model, path in zip(MODELS, paths):
            with path.open("x", encoding="utf-8", buffering=1) as f:
                await evaluate_model(session, items, model, f)


async def run(args):
    import aiohttp

    phase = "eval" if not args.config else ("failover" if args.config == "failover" else "load")
    phase_file = Path(os.environ.get("HW_PHASE_FILE", Path.home() / "hw/PHASE"))
    if phase_file.exists() and phase_file.read_text().strip() != phase:
        raise SystemExit(f"Expected {phase_file} to contain {phase}")
    key = os.environ.get("AI_API_KEY")
    if not key:
        raise SystemExit("Set AI_API_KEY to match NGINX")
    headers = {"Authorization": f"Bearer {key}", "X-Attempt": "1"}
    # Disable aiohttp's rounding to the next full second for long timeouts.
    timeout = aiohttp.ClientTimeout(total=TIMEOUT, ceil_threshold=TIMEOUT + 1)
    connector = aiohttp.TCPConnector(limit=0)
    async with aiohttp.ClientSession(headers=headers, connector=connector, timeout=timeout,
                                     trust_env=False) as session:
        if args.config:
            await benchmark(session, args)
        else:
            await evaluate(session, args)


def self_test():
    import unittest

    class SummaryTests(unittest.TestCase):
        def row(self, start, ttft=2000, speed_ms=1000, **kwargs):
            row = dict(config="c3", n=4, run=1, level_start=utc(0), t_start=utc(start),
                       t_first=utc(start + ttft), t_end=utc(start + ttft + speed_ms),
                       completion_tokens=16, error=None, status=200, stream_broken=False)
            return {**row, **kwargs}

        def test_window_drain_and_first_run(self):
            rows = [self.row(t) for t in (9999, 10000, 69999, 70000)]
            rows.append(self.row(12000, run=2, error="timeout"))
            result = summarize(rows)["c3"]
            self.assertEqual(result["capacity"], 4)
            level = result["levels"][0]
            self.assertEqual(level["requests"], 2)
            self.assertEqual(level["tokens_per_s"], 32 / 60)
            self.assertEqual(level["throughput_rps"], 2 / 60)
            self.assertEqual(level["speed_p5_tps"], 15)

        def test_percentiles_and_errors(self):
            rows = [self.row(12000, i) for i in range(1, 21)]
            rows[-1] = self.row(12000, 2100, 1001)
            level = summarize(rows)["c3"]["levels"][0]
            self.assertEqual(level["ttft_p95_ms"], 19)
            self.assertLess(level["speed_p5_tps"], 15)
            self.assertFalse(level["pass"])
            rows = [self.row(10000)] * 99 + [self.row(11000, status=0, error="timeout")]
            self.assertEqual(summarize(rows)["c3"]["capacity"], 0)
            self.assertEqual(summarize(rows + [self.row(12000)])["c3"]["capacity"], 4)
            self.assertEqual(summarize(rows[-1:])["c3"]["capacity"], 0)

        def test_crossing_stop(self):
            rows = [self.row(t, config="failover", error="cut", stream_broken=True)
                    for t in (0, 29000, 30000, 39999, 40000, 90000)]
            result = summarize(rows)["failover"]
            self.assertEqual(result["errors_0_30"], 1)
            self.assertEqual(result["stream_broken_30_40"], 3)
            self.assertEqual(result["errors_40_90"], 1)
            self.assertFalse(result["pass"])

    suite = unittest.defaultTestLoader.loadTestsFromTestCase(SummaryTests)
    return 0 if unittest.TextTestRunner().run(suite).wasSuccessful() else 1


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    modes = parser.add_mutually_exclusive_group(required=True)
    modes.add_argument("--config", choices=(*CONFIGS, "failover"))
    for name in ("eval-val", "eval-hidden", "compute-metrics", "summarize", "self-test"):
        modes.add_argument("--" + name, action="store_true")
    parser.add_argument("--results-dir", type=Path, default=os.environ.get("RESULTS_DIR", "/root/hw/results"))
    parser.add_argument("--hidden-dir", type=Path, default=os.environ.get("HIDDEN_DIR", "/root/hw/hidden_eval"))
    args = parser.parse_args(argv)
    if args.self_test:
        return self_test()
    if args.summarize:
        print(json.dumps(save_summary(args.results_dir / "serving"), indent=2))
    elif args.compute_metrics:
        print(json.dumps(validation_metrics(args.results_dir / "train"), indent=2))
    else:
        asyncio.run(run(args))
    return 0


if __name__ == "__main__":
    sys.exit(main())
