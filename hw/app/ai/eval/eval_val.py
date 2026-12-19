"""M3 / validation: Baseline vs trained on the 800 validation rows of split.json (phase `eval`).

Reads  $RESULTS_DIR/train/split.json + val.jsonl (written by ai/train/prepare_data.py) and checks that
val.jsonl holds exactly the `val` ids of split.json (same sha256 of the trimmed instruction, 800 rows,
every id i mod 10 = 8). Then sends every row through NGINX http://127.0.0.1:8080 twice
(`baseline` first, then `trained`; 4 in flight, 1 request per row, no retry, stream, temperature 0,
max_tokens 256) and writes both rounds to
  $RESULTS_DIR/train/val_predictions.jsonl   (schema of predictions.jsonl + `truth`)
Finally prints macro_f1_category / acc_intent / json_valid_pct per model (ai/common/metrics.py) and
writes $RESULTS_DIR/train/COMPARE.md with the table if that file does not exist yet.

Usage on the GPU host:
  echo eval > ~/hw/PHASE
  export AI_API_KEY=...
  python3 ai/eval/eval_val.py
  python3 ai/eval/eval_val.py --metrics-only     # recompute from an existing val_predictions.jsonl

CPU dry-run (mock upstream in-process, fake 40-row split in /tmp/hw-dryrun/train):
  python3 ai/eval/eval_val.py --dry-run [--limit 40]
"""
from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import sys
import time
from pathlib import Path

AI = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(AI / "loadgen"))
sys.path.insert(0, str(AI))

import harness  # noqa: E402
import loadgen  # noqa: E402
from common.prompt import target_json  # noqa: E402

N_VAL = 800
OUT = "val_predictions.jsonl"


def sha256_text(s: str) -> str:
    return hashlib.sha256(s.strip().encode("utf-8")).hexdigest()


def make_dry_split(folder: Path, n: int) -> None:
    """Fake split.json + val.jsonl with the same fields prepare_data.py writes."""
    folder.mkdir(parents=True, exist_ok=True)
    rows = []
    for k in range(n):
        text = harness.SAMPLE_TEXTS[k % len(harness.SAMPLE_TEXTS)] + f" please ({k})"
        c, i = harness.truth_for(text)
        rows.append({"id": 10 * k + 8, "instruction": text, "category": c, "intent": i,
                     "target": target_json(c, i, "We are sorry for the trouble with {{Order Number}}.")})
    split = {"tag": loadgen.TAG, "train": [], "val": [{"id": r["id"], "sha256": sha256_text(r["instruction"])}
                                                     for r in rows]}
    (folder / "split.json").write_text(json.dumps(split, indent=1) + "\n", encoding="utf-8")
    with (folder / "val.jsonl").open("w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")


def load_items(folder: Path, expect: int | None):
    """[(id, text, truth)] in split.json `val` order, after checking val.jsonl against split.json."""
    split = json.loads((folder / "split.json").read_text(encoding="utf-8"))
    want = [(str(v["id"]), v["sha256"]) for v in split["val"]]
    rows = {str(r["id"]): r for r in loadgen.read_rows(folder / "val.jsonl")}
    if expect is not None and len(want) != expect:
        raise SystemExit(f"split.json has {len(want)} val ids, expected {expect}")
    if len({i for i, _ in want}) != len(want) or set(rows) != {i for i, _ in want}:
        raise SystemExit("val.jsonl ids differ from split.json `val` (rerun ai/train/prepare_data.py)")
    items = []
    for item, digest in want:
        r = rows[item]
        if int(item) % 10 != 8:
            raise SystemExit(f"id {item} is not in the validation pool (i mod 10 != 8)")
        if sha256_text(r["instruction"]) != digest:
            raise SystemExit(f"sha256 mismatch for val id {item}")
        target = json.loads(r["target"])
        truth = {"category": target["category"], "intent": target["intent"],
                 "reply_len": len(target["reply"].strip())}
        items.append((item, r["instruction"], truth))
    return items


def report(folder: Path) -> dict:
    metrics = loadgen.validation_metrics(folder)        # ai/common/metrics.compute_all per model
    loadgen.compare(folder)                             # prints the table; writes COMPARE.md only if absent
    out = {m: {k: v[k] for k in ("M", "macro_f1_category", "acc_intent", "json_valid_pct")}
           for m, v in metrics.items()}
    out["delta_macro_f1_category"] = round(
        metrics["trained"]["macro_f1_category"] - metrics["baseline"]["macro_f1_category"], 3)
    for model in loadgen.MODELS:
        print(f"{model}: macro_f1={out[model]['macro_f1_category']:.3f} "
              f"acc_intent={out[model]['acc_intent']:.1f} json_valid={out[model]['json_valid_pct']:.1f}")
    print(json.dumps(out))
    return out


async def run_rounds(a, items, path: Path) -> None:
    mock = None
    if a.dry_run:
        mock = harness.MockUpstream()
        harness.use_mock(await mock.start())
    else:
        harness.use_mock(None)
    try:
        async with harness.open_session(harness.api_key(a.dry_run)) as session:
            await harness.preflight(session)
            with path.open("x", encoding="utf-8", buffering=1) as f:
                for model in loadgen.MODELS:            # baseline, then trained
                    t0 = time.monotonic()
                    print(f"[{model}] {len(items)} val rows via {loadgen.URL}", flush=True)
                    await loadgen.evaluate_model(session, items, model, f)
                    print(f"[{model}] done in {time.monotonic() - t0:.1f} s", flush=True)
    finally:
        harness.use_mock(None)
        if mock is not None:
            await mock.close()


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--results-dir", type=Path, default=None,
                    help="results root (default $RESULTS_DIR or /root/hw/results; dry-run: /tmp/hw-dryrun)")
    ap.add_argument("--metrics-only", action="store_true", help="no requests; recompute metrics from the file")
    ap.add_argument("--dry-run", action="store_true", help="CPU test against an in-process mock upstream")
    ap.add_argument("--limit", type=int, default=40, help="dry-run only: number of fake validation rows")
    a = ap.parse_args(argv)
    if a.dry_run:
        a.results_dir = a.results_dir or harness.DRY_RESULTS
    folder = (a.results_dir or harness.default_results_dir()) / "train"
    path = folder / OUT
    if a.metrics_only:
        report(folder)
        return 0

    if a.dry_run:
        make_dry_split(folder, a.limit)
        for name in (OUT, "COMPARE.md"):
            (folder / name).unlink(missing_ok=True)
    else:
        harness.check_phase("eval")
        harness.api_key(False)
    harness.ensure_aiohttp()
    if path.exists():
        raise SystemExit(f"{path} exists; refusing to repeat requests (use --metrics-only)")
    items = load_items(folder, None if a.dry_run else N_VAL)
    asyncio.run(run_rounds(a, items, path))

    ids = [i for i, _, _ in items]
    rows = list(loadgen.read_rows(path))
    ok = True
    for model in loadgen.MODELS:
        rep = harness.verify_rows([r for r in rows if r.get("model") == model], ids, model, with_truth=True)
        print(json.dumps(rep))
        ok = ok and rep["ok"]
    report(folder)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
