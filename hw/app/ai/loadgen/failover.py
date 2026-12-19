"""C4 / failover of system c3 (phase `failover`, after the c3 capacity run).

Protocol (README-final "Serving · Failover", track B):
  - N_f = max(1, floor(c3 capacity * 0.5)), capacity taken from run 1 of c3 in loadgen_raw.jsonl
  - 90 s closed-loop load, no warm-up, second 0 = start of the load; user u sends ORDER[(u + j) % len]
    with the real prompt (stream, temperature 0, max_tokens 256) through http://127.0.0.1:8080
  - at second 30 (+-2 s) SIGKILL the whole process group of the GPU 1 replica (vLLM port 8002, PID from
    /run/supporttriage/vllm_8002.pid, checked to be `vllm serve ... --port 8002`); keep it down until 90 s
  - every request is appended to serving/loadgen_raw.jsonl with config=failover, run=1
  - serving/failover_timeline.json: tag, n_users, t0_utc, stop_utc, restart_utc, stopped_upstreams
  - after 90 s and the drain, both replicas are restored with `ai/serve/start_c3.sh c3`
    (same environment as the first start, incl. ADAPTER_DIR; default $RESULTS_DIR/train/adapter)
  - summary.json is rebuilt (errors / stream_broken per window [0,30) [30,40) [40,90); pass = errors_40_90 == 0)

Usage on the GPU host:
  echo failover > ~/hw/PHASE
  export AI_API_KEY=...
  python3 ai/loadgen/failover.py            # refuses to run twice or before c3 was measured
  python3 ai/loadgen/failover.py --check    # pre-flight only: N_f, replica PID, nothing is sent

CPU dry-run (mock NGINX + 2 fake replicas in-process; time runs --time-scale x faster; /tmp/hw-dryrun):
  python3 ai/loadgen/failover.py --dry-run [--n-users 4] [--time-scale 6]
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import signal
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import harness  # noqa: E402
import loadgen  # noqa: E402

STOP_S, DURATION_S, STOP_TOLERANCE_S = 30, 90, 2
UPSTREAM = "127.0.0.1:8002"


class ScaledClock(loadgen.Clock):
    """loadgen.Clock whose milliseconds run `scale` times faster (dry-run only)."""

    def __init__(self, scale: float = 1.0):
        super().__init__()
        self.scale = scale

    def now(self):
        return self.start + int((time.monotonic_ns() - self.origin) * self.scale) // 1_000_000

    async def sleep_until(self, second: float) -> None:
        left_ms = second * 1000 - (self.now() - self.start)
        await asyncio.sleep(max(0.0, left_ms / 1000 / self.scale))


def failover_users(raw: Path) -> int:
    rows = list(loadgen.read_rows(raw)) if raw.exists() else []
    if any(r["config"] == "failover" for r in rows):
        raise SystemExit("Failover already recorded in loadgen_raw.jsonl (hw_checker uses run 1 only)")
    c3 = loadgen.summarize(rows)["c3"]
    if not c3["levels"]:
        raise SystemExit("Measure c3 before failover (python3 ai/loadgen/loadgen.py --config c3)")
    return max(1, c3["capacity"] // 2)


async def run_failover(session, items, folder: Path, n: int, clock: ScaledClock, stop, restore) -> dict:
    """Load + stop at 30 s + restore after 90 s. `stop`/`restore` are async callables."""
    timeline = folder / "failover_timeline.json"
    event = {"tag": loadgen.TAG, "n_users": n, "t0_utc": loadgen.utc(clock.start), "stop_utc": None,
             "restart_utc": None, "stopped_upstreams": [UPSTREAM]}

    def record():
        timeline.write_text(json.dumps(event, indent=2) + "\n", encoding="utf-8")

    async def stopper():
        await clock.sleep_until(STOP_S)
        await stop()
        event["stop_utc"] = loadgen.utc(clock.now())
        record()
        offset = (clock.now() - clock.start) / 1000
        print(f"stopped {UPSTREAM} at +{offset:.3f} s", flush=True)
        if abs(offset - STOP_S) > STOP_TOLERANCE_S:
            print(f"WARNING: stop at +{offset:.3f} s is outside {STOP_S}+-{STOP_TOLERANCE_S} s", file=sys.stderr)

    record()
    raw = folder / loadgen.RAW
    try:
        with raw.open("a", encoding="utf-8", buffering=1) as output:
            await asyncio.gather(loadgen.run_level(session, items, output, "failover", n, 1, clock), stopper())
    finally:
        if event["stop_utc"]:
            await clock.sleep_until(DURATION_S)
            await restore()
            event["restart_utc"] = loadgen.utc(clock.now())
            record()
            print("restored c3", flush=True)
    return event


def real_callbacks(folder: Path):
    pid = loadgen.replica_group()                       # validates the PID file before any load is sent

    async def stop():
        if loadgen.replica_group() != pid:
            raise RuntimeError("Replica PID changed during measurement")
        os.killpg(pid, signal.SIGKILL)

    async def restore():
        env = os.environ.copy()
        env.setdefault("ADAPTER_DIR", str(folder.parent / "train" / "adapter"))
        proc = await asyncio.create_subprocess_exec("bash", str(loadgen.AI / "serve" / "start_c3.sh"), "c3", env=env)
        if await proc.wait() != 0:
            raise RuntimeError("Failed to restore c3 (ai/serve/start_c3.sh c3)")

    return pid, stop, restore


async def main_async(a, folder: Path, items, n: int) -> dict:
    mock = None
    if a.dry_run:
        mock = harness.MockUpstream(token_delay=0.01)
        harness.use_mock(await mock.start())

        async def stop():
            mock.stop(UPSTREAM)

        async def restore():
            mock.restore(UPSTREAM)
    else:
        harness.use_mock(None)
        _, stop, restore = real_callbacks(folder)
    try:
        async with harness.open_session(harness.api_key(a.dry_run)) as session:
            await harness.preflight(session)
            print(f"failover: n_users={n} items={len(items)} via {loadgen.URL}", flush=True)
            return await run_failover(session, items, folder, n, ScaledClock(a.time_scale), stop, restore)
    finally:
        harness.use_mock(None)
        if mock is not None:
            await mock.close()


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--results-dir", type=Path, default=None,
                    help="results root (default $RESULTS_DIR or /root/hw/results; dry-run: /tmp/hw-dryrun)")
    ap.add_argument("--hidden-dir", type=Path, default=None, help="default $HIDDEN_DIR or /root/hw/hidden_eval")
    ap.add_argument("--check", action="store_true", help="pre-flight only (N_f, PID of port 8002); sends nothing")
    ap.add_argument("--dry-run", action="store_true", help="CPU test with the in-process mock upstream")
    ap.add_argument("--n-users", type=int, default=4, help="dry-run only (real runs use N_f from c3)")
    ap.add_argument("--time-scale", type=float, default=6.0, help="dry-run only: 90 s run in 90/scale s")
    a = ap.parse_args(argv)
    if a.dry_run:
        a.results_dir = a.results_dir or harness.DRY_RESULTS
        a.hidden_dir = a.hidden_dir or harness.make_dry_hidden(a.results_dir / "hidden_eval", 40)
    else:
        a.time_scale = 1.0
    folder = (a.results_dir or harness.default_results_dir()) / "serving"
    hidden = a.hidden_dir or harness.default_hidden_dir()
    folder.mkdir(parents=True, exist_ok=True)
    raw = folder / loadgen.RAW

    if a.dry_run:
        raw.unlink(missing_ok=True)                    # scratch log: failover only
        n = a.n_users
    else:
        harness.check_phase("failover")
        n = failover_users(raw)
        pid = loadgen.replica_group()
        print(f"N_f = {n} · replica 8002 PID/PGID {pid} · raw {raw}")
        if a.check:
            return 0
        harness.api_key(False)
    harness.ensure_aiohttp()
    items = [(i, loadgen.payload(text)) for i, text in loadgen.hidden_items(hidden)]
    event = asyncio.run(main_async(a, folder, items, n))
    result = loadgen.save_summary(folder)
    print(json.dumps({"timeline": event, "failover": result.get("failover")}, indent=2))
    return 0 if result.get("failover", {}).get("pass") else 1


if __name__ == "__main__":
    sys.exit(main())
