"""M1 (phase `setup`): download the Bitext dataset and build train 8,000 / validation 800 from SEED.

Split rule (problem.md section 2), i = row number of split `train` starting at 0:
  i mod 10 in 0..7 -> train pool · i mod 10 == 8 -> validation pool · i mod 10 == 9 -> NEVER USED
  train = sorted(random.Random(SEED).sample(train_pool, 8000))
  val   = sorted(random.Random(SEED).sample(val_pool, 800))
Target = JSON {"category", "intent", "reply"} with reply = first 300 characters of `response`.

Writes to $RESULTS_DIR/train/ (default /root/hw/results/train/):
  split.json      {"train": [{"id", "sha256"}...], "val": [...]}  id = row number i,
                  sha256 = sha256 of the instruction (UTF-8, trimmed)
  DATA-CARD.md    source, license, rule, counts per category / intent
  train.jsonl     8,000 rows {id, instruction, category, intent, target, messages}
  val.jsonl       800 rows (same format)
  prompt.md       system prompt + message format (ai/common/prompt.py)

Usage:  HF_TOKEN=... python ai/train/prepare_data.py   [--results_dir DIR]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import random
import statistics
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "common"))
from prompt import (CATEGORIES, INTENT_TO_CATEGORY, SYSTEM_PROMPT, build_messages,  # noqa: E402
                    prompt_markdown, prompt_sha256, target_json)

DATASET = "bitext/Bitext-customer-support-llm-chatbot-training-dataset"
SEED = 4244117970          # int(sha256("axq9g1jdl41z")[:8], 16)
TAG = "hw-29b-axq9g1"
N_ROWS = 26872
N_TRAIN, N_VAL = 8000, 800
LICENSE_FALLBACK = "cdla-sharing-1.0 (Community Data License Agreement – Sharing, Version 1.0)"


def sha256_text(s: str) -> str:
    return hashlib.sha256(s.strip().encode("utf-8")).hexdigest()


def select_split(n_rows: int, seed: int = SEED) -> tuple[list[int], list[int]]:
    train_pool = [i for i in range(n_rows) if i % 10 <= 7]
    val_pool = [i for i in range(n_rows) if i % 10 == 8]
    train = sorted(random.Random(seed).sample(train_pool, N_TRAIN))
    val = sorted(random.Random(seed).sample(val_pool, N_VAL))
    assert not any(i % 10 == 9 for i in train + val), "row with i mod 10 = 9 selected"
    assert not set(train) & set(val)
    return train, val


def load_rows(local: str | None):
    if local:  # offline copy (jsonl/csv/parquet) with the same columns, in the original row order
        from datasets import load_dataset
        kind = {"jsonl": "json", "json": "json", "csv": "csv", "parquet": "parquet"}[local.rsplit(".", 1)[-1]]
        ds = load_dataset(kind, data_files=local, split="train")
        lic = None
    else:
        from datasets import load_dataset
        ds = load_dataset(DATASET, split="train", token=os.environ.get("HF_TOKEN") or None)
        lic = getattr(ds.info, "license", None) or None
    return ds, lic


def row_record(i: int, r: dict) -> dict:
    instruction = r["instruction"]
    return {"id": i, "instruction": instruction, "category": r["category"], "intent": r["intent"],
            "target": target_json(r["category"], r["intent"], r["response"]),
            "messages": build_messages(instruction) + [
                {"role": "assistant", "content": target_json(r["category"], r["intent"], r["response"])}]}


def table(counter_train: Counter, counter_val: Counter, keys: list[str], head: str) -> str:
    lines = [f"| {head} | train | validation |", "|---|---:|---:|"]
    for k in keys:
        lines.append(f"| `{k}` | {counter_train.get(k, 0):,} | {counter_val.get(k, 0):,} |")
    lines.append(f"| **รวม** | **{sum(counter_train.values()):,}** | **{sum(counter_val.values()):,}** |")
    return "\n".join(lines)


def data_card(train_rows, val_rows, license_str, n_rows, dup_info) -> str:
    cats = list(CATEGORIES)
    intents = [i for c in cats for i in CATEGORIES[c]]
    ct, cv = Counter(r["category"] for r in train_rows), Counter(r["category"] for r in val_rows)
    it, iv = Counter(r["intent"] for r in train_rows), Counter(r["intent"] for r in val_rows)
    ilen = [len(r["instruction"].strip()) for r in train_rows]
    rlen = [len(json.loads(r["target"])["reply"]) for r in train_rows]
    intent_table = ["| `category` | `intent` | train | validation |", "|---|---|---:|---:|"]
    for c in cats:
        for i in CATEGORIES[c]:
            intent_table.append(f"| `{c}` | `{i}` | {it.get(i, 0):,} | {iv.get(i, 0):,} |")
    intent_table.append(f"| **รวม** | | **{sum(it.values()):,}** | **{sum(iv.values()):,}** |")
    return f"""# DATA-CARD · SupportTriage (ข้อ 5 · แทร็ก B · `{TAG}`)

| เรื่อง | ค่า |
|---|---|
| Dataset | [`{DATASET}`](https://huggingface.co/datasets/{DATASET}) split `train` ({n_rows:,} แถว) |
| สัญญาอนุญาต | {license_str} — ตรวจจากหน้า Dataset บน Hugging Face |
| คอลัมน์ที่ใช้ | `instruction` (ข้อความลูกค้า = input) · `category` · `intent` · `response` (ตัด 300 ตัวอักษรแรกเป็น `reply`) |
| SEED | `{SEED}` = `int(sha256("axq9g1jdl41z")[:8], 16)` |
| กองเทรน | i mod 10 = 0–7 → {sum(1 for i in range(n_rows) if i % 10 <= 7):,} แถว |
| กอง validation | i mod 10 = 8 → {sum(1 for i in range(n_rows) if i % 10 == 8):,} แถว |
| ห้ามใช้ | i mod 10 = 9 → {sum(1 for i in range(n_rows) if i % 10 == 9):,} แถว (ไม่ถูกเลือก ตรวจด้วย assert) |
| ชุดเทรน | `sorted(random.Random(SEED).sample(กองเทรน, {N_TRAIN}))` → **{len(train_rows):,} แถว** |
| Validation | `sorted(random.Random(SEED).sample(กอง validation, {N_VAL}))` → **{len(val_rows):,} แถว** |
| `split.json` | `id` = เลขแถว i · `sha256` = sha256 ของ `instruction` (UTF-8 ตัดช่องว่างหัวท้าย) |
| เป้าหมายตอนเทรน | `{{"category": ..., "intent": ..., "reply": response[:300]}}` (ตัวแทนค่าเช่น `{{{{Order Number}}}}` คงไว้) |
| system prompt | sha256 `{prompt_sha256()[:16]}…` (ดู `prompt.md`) |
| ความยาว `instruction` (train) | min {min(ilen)} · median {statistics.median(ilen):g} · max {max(ilen)} ตัวอักษร |
| ความยาว `reply` (train) | min {min(rlen)} · median {statistics.median(rlen):g} · max {max(rlen)} ตัวอักษร |
| ข้อความซ้ำ | {dup_info} |

## จำนวนแยกตามหมวด (`category` · 11 หมวด)

{table(ct, cv, cats, "`category`")}

## จำนวนแยกตามเจตนา (`intent` · 27 เจตนา)

{chr(10).join(intent_table)}

## ข้อจำกัด

- ข้อความเป็นภาษาอังกฤษสังเคราะห์ มีคำสะกดผิดตามต้นฉบับ ไม่มีข้อมูลส่วนบุคคลจริง (ใช้ตัวแทนค่า `{{{{...}}}}`)
- `reply` ถูกตัดที่ 300 ตัวอักษร จึงอาจจบกลางประโยค (คุณภาพของ `reply` ไม่คิดเป็นตัวชี้วัด)
- แถว i mod 10 = 9 (ชุดวัดผลลับมาจากกองนี้) ไม่ถูกใช้ในการเทรน เลือก checkpoint หรือปรับ prompt
"""


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--results_dir", default=os.environ.get("RESULTS_DIR", "/root/hw/results"))
    ap.add_argument("--local_file", help="offline copy of the dataset (jsonl/csv/parquet, original row order)")
    a = ap.parse_args(argv)
    out = Path(a.results_dir) / "train"
    out.mkdir(parents=True, exist_ok=True)

    ds, lic = load_rows(a.local_file)
    n_rows = len(ds)
    if n_rows != N_ROWS:
        print(f"WARNING: dataset has {n_rows} rows, problem.md says {N_ROWS}", file=sys.stderr)
    for col in ("instruction", "category", "intent", "response"):
        assert col in ds.column_names, f"missing column {col}"
    train_ids, val_ids = select_split(n_rows)

    train_rows = [row_record(i, ds[i]) for i in train_ids]
    val_rows = [row_record(i, ds[i]) for i in val_ids]
    for r in train_rows + val_rows:
        assert INTENT_TO_CATEGORY.get(r["intent"]) == r["category"], f"unknown label in row {r['id']}"

    # Exact-text overlap with the forbidden pool (information only; hidden set is de-duplicated by the teacher)
    forbidden = {sha256_text(ds[i]["instruction"]) for i in range(9, n_rows, 10)}
    used = [sha256_text(r["instruction"]) for r in train_rows + val_rows]
    dup_info = (f"ข้อความใน train+val ที่ตรงกับข้อความในแถว i mod 10 = 9 ทั้งข้อความ: "
                f"{sum(1 for h in used if h in forbidden)} · ซ้ำกันเองภายใน train+val: {len(used) - len(set(used))}")

    split = {"tag": TAG, "seed": SEED, "dataset": DATASET, "id_field": "row index i of split train",
             "sha256_of": "instruction (UTF-8, stripped)",
             "train": [{"id": r["id"], "sha256": sha256_text(r["instruction"])} for r in train_rows],
             "val": [{"id": r["id"], "sha256": sha256_text(r["instruction"])} for r in val_rows]}
    (out / "split.json").write_text(json.dumps(split, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    for name, rows in (("train.jsonl", train_rows), ("val.jsonl", val_rows)):
        with open(out / name, "w", encoding="utf-8") as f:
            for r in rows:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
    (out / "prompt.md").write_text(prompt_markdown(), encoding="utf-8")
    (out / "DATA-CARD.md").write_text(data_card(train_rows, val_rows, lic or LICENSE_FALLBACK, n_rows, dup_info),
                                      encoding="utf-8")
    print(json.dumps({"rows": n_rows, "train": len(train_rows), "val": len(val_rows),
                      "train_first": train_ids[:5], "val_first": val_ids[:5], "out": str(out),
                      "prompt_sha256": prompt_sha256()[:16], "system_prompt_chars": len(SYSTEM_PROMPT)}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
