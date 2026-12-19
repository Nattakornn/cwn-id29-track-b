"""Recompute the quality metrics with ai/common/metrics.py (problem.md section 6).

Validation (has truth):  $RESULTS_DIR/train/val_predictions.jsonl
  macro_f1_category (3 decimals) · acc_intent (%, 1 decimal) · json_valid_pct (%, 1 decimal) per model,
  plus per-category tp/fp/fn/f1 with --per-category.
  --check-compare   compare the table in $RESULTS_DIR/train/COMPARE.md with the recomputed numbers (M4a)
  --write-compare   write the table to COMPARE.md only if the file does not exist yet

Hidden set (no truth here, hw_checker has it):  $RESULTS_DIR/quality/{baseline_,}predictions.jsonl
  --hidden          lines, errors and json_valid_pct per file, category counts, and with
  --review N        the N trained answers most worth checking by eye for COMPARE.md (M4b):
                    null answers first, then baseline/trained disagreement, then lowest conf_pct.
                    --hidden-dir adds the input text of each id.

  python3 ai/eval/compute_metrics.py [--results-dir DIR] [--per-category] [--check-compare]
  python3 ai/eval/compute_metrics.py --hidden --review 15 --hidden-dir $HIDDEN_DIR
  python3 ai/eval/compute_metrics.py --dry-run     # the 6-message example of problem.md: 0.656 / 50.0 / 100.0
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
from collections import Counter
from pathlib import Path

AI = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(AI))

from common.metrics import compute_all, json_valid_pct  # noqa: E402

MODELS = ("baseline", "trained")
HIDDEN = {"baseline": "baseline_predictions.jsonl", "trained": "predictions.jsonl"}


def read_rows(path: Path):
    with path.open(encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def val_metrics(path: Path) -> dict:
    groups = {m: [] for m in MODELS}
    for r in read_rows(path):
        if r.get("model") not in groups or not isinstance(r.get("truth"), dict):
            raise SystemExit(f"bad line in {path}: model={r.get('model')!r} truth={r.get('truth')!r}")
        groups[r["model"]].append({"truth_category": r["truth"]["category"], "truth_intent": r["truth"]["intent"],
                                   "answer": r.get("answer")})
    for m, rows in groups.items():
        if not rows:
            raise SystemExit(f"no `{m}` lines in {path}")
    if len(groups["baseline"]) != len(groups["trained"]):
        raise SystemExit("baseline and trained have a different number of lines")
    return {m: compute_all(rows) for m, rows in groups.items()}


def table(metrics: dict) -> str:
    lines = ["## Validation", "", "| Model | M | macro_f1_category | acc_intent (%) | json_valid_pct (%) |",
             "|---|---:|---:|---:|---:|"]
    for m in MODELS:
        v = metrics[m]
        lines.append(f"| {m} | {v['M']} | {v['macro_f1_category']:.3f} | {v['acc_intent']:.1f} | "
                     f"{v['json_valid_pct']:.1f} |")
    return "\n".join(lines) + "\n"


ROW = re.compile(r"^\|\s*`?(baseline|trained)`?\s*\|\s*(\d+)\s*\|\s*([0-9.]+)\s*\|\s*([0-9.]+)\s*\|\s*([0-9.]+)\s*\|",
                 re.M | re.I)


def check_compare(path: Path, metrics: dict) -> list[str]:
    """Differences between the first baseline/trained rows of COMPARE.md and the recomputed metrics."""
    found = {}
    for m in ROW.finditer(path.read_text(encoding="utf-8")):
        found.setdefault(m.group(1).lower(), m.groups()[1:])
    diffs = []
    for model in MODELS:
        if model not in found:
            diffs.append(f"{model}: no table row in {path}")
            continue
        M, f1, acc, jv = found[model]
        want = metrics[model]
        for name, got, exp in (("M", int(M), want["M"]), ("macro_f1_category", f1, f"{want['macro_f1_category']:.3f}"),
                               ("acc_intent", acc, f"{want['acc_intent']:.1f}"),
                               ("json_valid_pct", jv, f"{want['json_valid_pct']:.1f}")):
            if str(got) != str(exp):
                diffs.append(f"{model}.{name}: COMPARE.md {got} != recomputed {exp}")
    return diffs


def hidden_report(folder: Path, review: int, hidden_dir: Path | None) -> dict:
    out, rows = {}, {}
    for model, name in HIDDEN.items():
        path = folder / name
        if not path.exists():
            continue
        rows[model] = read_rows(path)
        ans = [r.get("answer") for r in rows[model]]
        ids = [r.get("id") for r in rows[model]]
        out[model] = {"file": str(path), "lines": len(ans), "unique_ids": len(set(ids)),
                      "errors": Counter(r.get("error") for r in rows[model] if r.get("error") is not None),
                      "json_valid_pct": json_valid_pct(ans),
                      "categories": Counter(a["category"] for a in ans if a)}
    if review and "trained" in rows:
        base = {r["id"]: r.get("answer") for r in rows.get("baseline", [])}

        def key(r):
            a, b = r.get("answer"), base.get(r["id"])
            disagree = bool(a and b and a["category"] != b["category"])
            return (a is not None, not disagree, a["conf_pct"] if a else 0)

        picks = []
        for r in sorted(rows["trained"], key=key)[:review]:
            a, b = r.get("answer"), base.get(r["id"])
            item = {"id": r["id"], "trained": a and f"{a['category']}/{a['intent']} conf {a['conf_pct']}",
                    "baseline": b and f"{b['category']}/{b['intent']}", "error": r.get("error")}
            if hidden_dir is not None and (hidden_dir / f"{r['id']}.txt").exists():
                item["text"] = (hidden_dir / f"{r['id']}.txt").read_text(encoding="utf-8").strip()[:200]
            picks.append(item)
        out["review"] = picks
    return out


def dry_run() -> int:
    """problem.md section 6 example (also in ai/common/test_metrics.py)."""
    truth = ["ORDER", "ORDER", "REFUND", "REFUND", "PAYMENT", "PAYMENT"]
    pred = ["ORDER", "REFUND", "REFUND", "REFUND", "PAYMENT", "ORDER"]
    ti = ["track_order", "cancel_order", "get_refund", "track_refund", "payment_issue", "payment_issue"]
    pi = ["track_order", "track_order", "get_refund", "get_refund", "payment_issue", "track_order"]
    rows = [{"truth_category": t, "truth_intent": i, "answer": {"category": p, "intent": q}}
            for t, i, p, q in zip(truth, ti, pred, pi)]
    m = compute_all(rows)
    got = (m["macro_f1_category"], m["acc_intent"], m["json_valid_pct"])
    print(json.dumps({k: m[k] for k in ("M", "macro_f1_category", "acc_intent", "json_valid_pct")}))
    if got != (0.656, 50.0, 100.0):
        print(f"FAIL: expected (0.656, 50.0, 100.0), got {got}", file=sys.stderr)
        return 1
    print("dry-run OK (0.656 / 50.0 / 100.0)")
    return 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--results-dir", type=Path, default=Path(os.environ.get("RESULTS_DIR", "/root/hw/results")))
    ap.add_argument("--file", type=Path, help="val predictions file (default RESULTS_DIR/train/val_predictions.jsonl)")
    ap.add_argument("--per-category", action="store_true", help="include tp/fp/fn/f1 per category")
    ap.add_argument("--check-compare", action="store_true", help="exit 1 if COMPARE.md differs from the file")
    ap.add_argument("--write-compare", action="store_true", help="write COMPARE.md if it does not exist")
    ap.add_argument("--hidden", action="store_true", help="summarise the hidden-set prediction files instead")
    ap.add_argument("--review", type=int, default=0, help="with --hidden: list N trained answers to check by eye")
    ap.add_argument("--hidden-dir", type=Path, default=None, help="with --review: show the input text")
    ap.add_argument("--dry-run", action="store_true", help="self-check on the problem.md example, no files")
    a = ap.parse_args(argv)
    if a.dry_run:
        return dry_run()
    if a.hidden:
        print(json.dumps(hidden_report(a.results_dir / "quality", a.review, a.hidden_dir), indent=1,
                         ensure_ascii=False))
        return 0
    folder = a.results_dir / "train"
    metrics = val_metrics(a.file or folder / "val_predictions.jsonl")
    out = {m: {k: v for k, v in metrics[m].items() if a.per_category or k != "per_category"} for m in MODELS}
    out["delta_macro_f1_category"] = round(metrics["trained"]["macro_f1_category"]
                                           - metrics["baseline"]["macro_f1_category"], 3)
    print(json.dumps(out, indent=1))
    print(table(metrics))
    compare = folder / "COMPARE.md"
    if a.write_compare and not compare.exists():
        compare.write_text(table(metrics), encoding="utf-8")
        print(f"wrote {compare}")
    if a.check_compare:
        diffs = check_compare(compare, metrics)
        for d in diffs:
            print("MISMATCH", d, file=sys.stderr)
        print("COMPARE.md matches" if not diffs else f"{len(diffs)} mismatches")
        return 1 if diffs else 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
