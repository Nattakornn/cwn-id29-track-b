"""Rebuild $RESULTS_DIR/serving/summary.json from loadgen_raw.jsonl (README-final "Serving", track B).

Same definitions as hw_checker, computed only from the raw timestamps (loadgen.summarize()):
  - counted request of a level = t_start in [level_start + 10 s, level_start + 70 s); late finishers still count
  - error = status != 200 · error set (timeout, connect, invalid SSE) · stream broken before [DONE]
            · completion_tokens < 2
  - ttft_ms = t_first - t_start · speed_tps = (completion_tokens - 1) / max(t_end - t_first, 1 ms)
  - nearest-rank percentiles on counted successful requests: ttft_p95_ms (q .95), speed_p5_tps (q .05)
  - throughput_rps = successes / 60 · tokens_per_s = sum(completion_tokens of successes) / 60
  - pass = ttft_p95_ms <= 2000 and speed_p5_tps >= 15 and error rate < 1 %; capacity = largest passing n
  - only run 1 of each (config, n) is used; later runs stay in the log for audit
  - failover: errors / stream_broken per window [0,30) [30,40) [40,90) s; pass = errors_40_90 == 0

Writes summary.json = {slo, c1, c2, c3: {capacity, levels: [{n, run, requests, error_rate_pct,
throughput_rps, tokens_per_s, ttft_p95_ms, speed_p5_tps, pass}]}, failover: {...}} and prints a table.

  python3 ai/loadgen/summarize.py                         # $RESULTS_DIR/serving/loadgen_raw.jsonl(.gz)
  python3 ai/loadgen/summarize.py --raw FILE --out FILE   # any raw file; --out - prints JSON only
  python3 ai/loadgen/summarize.py --dry-run               # synthetic raw in /tmp/hw-dryrun/serving
"""
from __future__ import annotations

import argparse
import gzip
import json
import os
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import loadgen  # noqa: E402

REQUIRED = ("config", "n", "run", "level_start", "t_start", "t_first", "t_end", "status", "error",
            "completion_tokens", "stream_broken")


def find_raw(serving: Path) -> Path:
    for name in (loadgen.RAW, loadgen.RAW + ".gz"):
        if (serving / name).exists():
            return serving / name
    raise SystemExit(f"no {loadgen.RAW} or {loadgen.RAW}.gz in {serving}")


def read_raw(path: Path):
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, "rt", encoding="utf-8") as f:
        for lineno, line in enumerate(f, 1):
            if not line.strip():
                continue
            row = json.loads(line)
            missing = [k for k in REQUIRED if k not in row]
            if missing:
                raise SystemExit(f"{path}:{lineno} missing {missing}")
            yield row


def summarize_file(path: Path) -> dict:
    return loadgen.summarize(read_raw(path))


def fmt(v, spec):
    return "-" if v is None else format(v, spec)


def table(result: dict) -> str:
    out = ["| config | n | requests | err % | rps | tokens/s | ttft p95 ms | speed p5 tps | pass |",
           "|---|---:|---:|---:|---:|---:|---:|---:|---|"]
    for config in loadgen.CONFIGS:
        for lv in result[config]["levels"]:
            out.append(f"| {config} | {lv['n']} | {lv['requests']} | {fmt(lv['error_rate_pct'], '.2f')} | "
                       f"{lv['throughput_rps']:.2f} | {lv['tokens_per_s']:.1f} | {fmt(lv['ttft_p95_ms'], 'd')} | "
                       f"{fmt(lv['speed_p5_tps'], '.1f')} | {'PASS' if lv['pass'] else 'fail'} |")
    caps = " · ".join(f"{c} capacity {result[c]['capacity']}" for c in loadgen.CONFIGS)
    out.append("\n" + caps)
    if "failover" in result:
        f = result["failover"]
        out.append(f"failover n={f['n_users']} errors 0-30/30-40/40-90 = {f['errors_0_30']}/{f['errors_30_40']}/"
                   f"{f['errors_40_90']} · stream_broken = {f['stream_broken_0_30']}/{f['stream_broken_30_40']}/"
                   f"{f['stream_broken_40_90']} · {'PASS' if f['pass'] else 'FAIL'}")
    return "\n".join(out)


def synth_raw(path: Path, seed: int = 7) -> None:
    """Synthetic raw log: c1 passes n=1 only, c2 up to 8, c3 up to 16, plus a failover run."""
    rng = random.Random(seed)
    cap = {"c1": 1, "c2": 8, "c3": 16}
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        base = 1_800_000_000_000
        for config in loadgen.CONFIGS:
            fails = 0
            for n in loadgen.LEVELS:
                ok = n <= cap[config]
                for user in range(n):
                    t = base + rng.randint(0, 300)
                    while t < base + 70_000:
                        ttft = rng.randint(80, 900) if ok else rng.randint(1500, 4000)
                        toks = rng.randint(30, 60)
                        dur = int((toks - 1) * 1000 / (rng.uniform(25, 60) if ok else rng.uniform(8, 20)))
                        loadgen.write_row(f, {"tag": loadgen.TAG, "request_id": "%032x" % rng.getrandbits(128),
                                              "x_upstream": "127.0.0.1:8001", "status": 200, "error": None,
                                              "t_start": loadgen.utc(t), "t_first": loadgen.utc(t + ttft),
                                              "t_end": loadgen.utc(t + ttft + dur), "completion_tokens": toks,
                                              "stream_broken": False, "ttft_ms": ttft, "speed_tps": None,
                                              "config": config, "n": n, "run": 1,
                                              "level_start": loadgen.utc(base), "user": user, "item_id": "x"})
                        t += ttft + dur
                base += 80_000
                fails = 0 if ok else fails + 1
                if fails == 2:
                    break
        for user in range(8):                           # failover: one broken stream at the 30 s stop
            t = base + 700 * (user + 1)
            while t < base + 90_000:
                broken = user == 0 and t < base + 30_000 <= t + 1500
                loadgen.write_row(f, {"tag": loadgen.TAG, "request_id": "%032x" % rng.getrandbits(128),
                                      "x_upstream": "127.0.0.1:8002", "status": 200,
                                      "error": "ClientPayloadError" if broken else None,
                                      "t_start": loadgen.utc(t), "t_first": loadgen.utc(t + 100),
                                      "t_end": loadgen.utc(t + 1500), "completion_tokens": 40,
                                      "stream_broken": broken, "config": "failover", "n": 8, "run": 1,
                                      "level_start": loadgen.utc(base), "user": user, "item_id": "x"})
                t += 1500


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--results-dir", type=Path, default=None,
                    help="results root (default $RESULTS_DIR or /root/hw/results; dry-run: /tmp/hw-dryrun)")
    ap.add_argument("--raw", type=Path, help="raw log (.jsonl or .jsonl.gz); default RESULTS_DIR/serving/")
    ap.add_argument("--out", help="output path, '-' = stdout only (default RESULTS_DIR/serving/summary.json)")
    ap.add_argument("--dry-run", action="store_true", help="summarise a synthetic raw log written to /tmp")
    a = ap.parse_args(argv)
    if a.dry_run:
        a.results_dir = a.results_dir or Path("/tmp/hw-dryrun")
        a.raw = a.raw or a.results_dir / "serving" / loadgen.RAW
        synth_raw(a.raw)
    serving = (a.results_dir or Path(os.environ.get("RESULTS_DIR", "/root/hw/results"))) / "serving"
    raw = a.raw or find_raw(serving)
    result = summarize_file(raw)
    text = json.dumps(result, indent=2, allow_nan=False) + "\n"
    if a.out == "-":
        sys.stdout.write(text)
        return 0
    out = Path(a.out) if a.out else serving / "summary.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(text, encoding="utf-8")
    print(table(result))
    print(f"wrote {out} (from {raw})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
