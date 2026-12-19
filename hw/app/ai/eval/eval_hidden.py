"""C2 / quality on the hidden set (phase `eval`, on the rented 2-GPU machine).

Sends every item of hidden_eval/ through NGINX http://127.0.0.1:8080 (system c3) twice:
  round 1  model `baseline` (no adapter) -> $RESULTS_DIR/quality/baseline_predictions.jsonl
  round 2  model `trained`  (LoRA)       -> $RESULTS_DIR/quality/predictions.jsonl
and copies hidden_eval/manifest.csv to $RESULTS_DIR/quality/manifest.csv (the .txt inputs are never copied).

Rules (README-final "quality on the hidden set" + problem.md):
  - ORDER = sorted(ids, key=sha256(f"{NONCE}:{id}")) with NONCE axq9g1jdl41z; manifest sha256 is checked first
  - 4 requests in flight · exactly 1 request per item · no retry (not even on timeout) · 60 s timeout
  - stream=true · temperature 0 · max_tokens 256 · logprobs top 1 · same prompt both rounds (ai/common/prompt.py)
  - request_id / x_upstream copied from the X-Request-Id / X-Upstream response headers
  - answer = parsed JSON {category, intent, conf_pct, reply_len} or null with `error` set (counted wrong)
  - the output file is written in ORDER even when requests finish out of order
  - an existing output file is never overwritten (no repeated requests). If round 1 finished and round 2
    did not start, run again with `--models trained`.

Usage on the GPU host:
  echo eval > ~/hw/PHASE
  export AI_API_KEY=...            # the key NGINX expects (type it, do not store it)
  python3 ai/eval/eval_hidden.py   # [--results-dir $RESULTS_DIR] [--hidden-dir $HIDDEN_DIR]

CPU dry-run (no GPU, no NGINX, mock upstream inside the process, writes to /tmp/hw-dryrun/quality):
  python3 ai/eval/eval_hidden.py --dry-run [--limit 40]
"""
from __future__ import annotations

import argparse
import asyncio
import json
import shutil
import sys
import time
from pathlib import Path

AI = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(AI / "loadgen"))
sys.path.insert(0, str(AI))

import harness  # noqa: E402
import loadgen  # noqa: E402

OUTPUTS = {"baseline": "baseline_predictions.jsonl", "trained": "predictions.jsonl"}


def parse_args(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--results-dir", type=Path, default=None,
                    help="results root (default $RESULTS_DIR or /root/hw/results; dry-run: /tmp/hw-dryrun)")
    ap.add_argument("--hidden-dir", type=Path, default=None,
                    help="folder with <id>.txt + manifest.csv (default $HIDDEN_DIR or /root/hw/hidden_eval; "
                         "dry-run: a generated fake set)")
    ap.add_argument("--models", nargs="+", choices=tuple(OUTPUTS), default=list(OUTPUTS),
                    help="rounds to run, in this order (default: baseline trained)")
    ap.add_argument("--dry-run", action="store_true",
                    help="CPU test against an in-process mock of NGINX+vLLM; never touches :8080 or real results")
    ap.add_argument("--limit", type=int, default=40, help="dry-run only: number of fake hidden items")
    ap.add_argument("--verify-only", action="store_true",
                    help="do not send anything; only check existing prediction files against the manifest")
    a = ap.parse_args(argv)
    if a.dry_run:
        a.results_dir = a.results_dir or harness.DRY_RESULTS
        if a.hidden_dir is None:
            a.hidden_dir = harness.make_dry_hidden(a.results_dir / "hidden_eval", a.limit)
    a.results_dir = a.results_dir or harness.default_results_dir()
    a.hidden_dir = a.hidden_dir or harness.default_hidden_dir()
    return a


def verify(folder: Path, order: list[str], models) -> bool:
    ok = True
    for model in models:
        path = folder / OUTPUTS[model]
        if not path.exists():
            print(f"missing {path}", file=sys.stderr)
            ok = False
            continue
        rep = harness.verify_predictions(path, order, model)
        print(json.dumps(rep, ensure_ascii=False))
        if rep["errors"]:
            print(f"WARNING: {rep['errors']} {model} items failed (kept as answer=null, counted wrong, "
                  "never re-sent)", file=sys.stderr)
        ok = ok and rep["ok"]
    return ok


async def run_rounds(a, items, folder: Path) -> None:
    mock = None
    if a.dry_run:
        mock = harness.MockUpstream()
        harness.use_mock(await mock.start())
    else:
        harness.use_mock(None)
    try:
        async with harness.open_session(harness.api_key(a.dry_run)) as session:
            await harness.preflight(session)
            for model in a.models:
                path = folder / OUTPUTS[model]
                t0 = time.monotonic()
                print(f"[{model}] {len(items)} items -> {path} (4 in flight, via {loadgen.URL})", flush=True)
                # open(..., "x"): never overwrite or append to an earlier round
                with path.open("x", encoding="utf-8", buffering=1) as f:
                    await loadgen.evaluate_model(session, items, model, f)
                print(f"[{model}] done in {time.monotonic() - t0:.1f} s", flush=True)
    finally:
        harness.use_mock(None)
        if mock is not None:
            await mock.close()


def main(argv=None) -> int:
    a = parse_args(argv)
    folder = a.results_dir / "quality"
    hidden = loadgen.hidden_items(a.hidden_dir)          # checks sha256 + returns items in ORDER
    order = [i for i, _ in hidden]
    print(f"hidden set: {len(order)} items · ORDER[:3] = {order[:3]}", flush=True)
    if a.verify_only:
        return 0 if verify(folder, order, a.models) else 1

    if not a.dry_run:
        harness.check_phase("eval")
        harness.api_key(False)
    harness.ensure_aiohttp()
    folder.mkdir(parents=True, exist_ok=True)
    if a.dry_run:                                         # fresh scratch outputs each dry-run
        for name in OUTPUTS.values():
            (folder / name).unlink(missing_ok=True)
    existing = [folder / OUTPUTS[m] for m in a.models if (folder / OUTPUTS[m]).exists()]
    if existing:
        raise SystemExit(f"Refusing to repeat requests, file exists: {', '.join(map(str, existing))}")
    shutil.copyfile(a.hidden_dir / "manifest.csv", folder / "manifest.csv")

    items = [(i, text, None) for i, text in hidden]
    asyncio.run(run_rounds(a, items, folder))
    return 0 if verify(folder, order, a.models) else 1


if __name__ == "__main__":
    sys.exit(main())
