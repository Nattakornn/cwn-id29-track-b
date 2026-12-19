"""M2 (phase `train`): QLoRA fine-tuning of Qwen/Qwen3-4B-Instruct-2507 for SupportTriage.

- Base model in 4-bit NF4 (double quant, bf16 compute); LoRA on q,k,v,o,gate,up,down. Only LoRA trains.
- Loss only on assistant tokens (the target JSON {"category","intent","reply"} + <|im_end|>).
- Data = train.jsonl / val.jsonl from prepare_data.py (rows i mod 10 = 9 are refused).
- seed 4244117970 for python/numpy/torch, LoRA init, batch order.
- Stops by itself: planned epochs, --max_steps, or the time budget (default 48 min from script start,
  final eval + save included, so the whole run ends before 50 minutes).
- 1 GPU:   python ai/train/train_qlora.py
  2 GPUs:  torchrun --standalone --nproc_per_node 2 ai/train/train_qlora.py      (DDP, same global batch)
  dry-run: python ai/train/train_qlora.py --max_steps 2 --limit 16           (writes to /tmp/hw-dryrun/train)
  setup:   python ai/train/train_qlora.py --download_only                    (fetch weights in phase `setup`)

Writes to $RESULTS_DIR/train/ (default /root/hw/results/train/):
  train-log.csv     tag,ts_utc,step,epoch,train_loss,lr,gpu_mem_mb      (1 row per optimizer step)
  val-log.csv       tag,ts_utc,epoch,step,val_loss,val_metric           (epoch 0 = before training, then
                    1 row per epoch; a time-budget stop adds 1 row at the fractional epoch; val_metric = val_loss)
  train-config.json method lora_rank epochs batch_size learning_rate seed gpus selected_checkpoint ...
  adapter/          best adapter (lowest val_loss, epochs > 0) -> vLLM --lora-modules trained=<this dir>
  weights/adapter.tar.gz   Release asset (deterministic tar.gz of adapter/)
  model-card.json   tag base_model train_seconds best_epoch files[{name,sha256,bytes}]
  curves.png        train loss per step + val loss
"""
from __future__ import annotations

import argparse
import contextlib
import csv
import gzip
import hashlib
import io
import json
import math
import os
import random
import shutil
import sys
import tarfile
import time
from datetime import datetime, timezone
from pathlib import Path

T_START = time.time()

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "common"))
from prompt import SYSTEM_PROMPT, build_messages, prompt_sha256  # noqa: E402

TAG = "hw-29b-axq9g1"
SEED = 4244117970          # int(sha256("axq9g1jdl41z")[:8], 16)
MODEL_ID = "Qwen/Qwen3-4B-Instruct-2507"
TARGET_MODULES = ["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"]
TRAIN_LOG_HEADER = ["tag", "ts_utc", "step", "epoch", "train_loss", "lr", "gpu_mem_mb"]
VAL_LOG_HEADER = ["tag", "ts_utc", "epoch", "step", "val_loss", "val_metric"]
DRYRUN_DIR = "/tmp/hw-dryrun/train"


def ts_utc() -> str:
    """ISO 8601 UTC with milliseconds and Z, e.g. 2026-12-19T03:04:05.678Z"""
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def parse_args(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    rd = os.environ.get("RESULTS_DIR", "/root/hw/results")
    ap.add_argument("--results_dir", default=rd)
    ap.add_argument("--data_dir", default=None, help="folder with train.jsonl/val.jsonl (default $RESULTS_DIR/train)")
    ap.add_argument("--out_dir", default=None, help="default $RESULTS_DIR/train (dry-run: /tmp/hw-dryrun/train)")
    ap.add_argument("--model", default=MODEL_ID)
    ap.add_argument("--epochs", type=int, default=2)
    ap.add_argument("--batch_size", type=int, default=16, help="global batch per optimizer step (all GPUs)")
    ap.add_argument("--micro_batch_size", type=int, default=8, help="per GPU per forward pass")
    ap.add_argument("--lr", type=float, default=2e-4)
    ap.add_argument("--min_lr_ratio", type=float, default=0.1, help="cosine decays to lr*ratio")
    ap.add_argument("--warmup_steps", type=int, default=20)
    ap.add_argument("--weight_decay", type=float, default=0.0)
    ap.add_argument("--lora_rank", type=int, default=16, help="<= vLLM --max-lora-rank (default 16)")
    ap.add_argument("--lora_alpha", type=int, default=32)
    ap.add_argument("--lora_dropout", type=float, default=0.05)
    ap.add_argument("--max_seq_len", type=int, default=768)
    ap.add_argument("--eval_batch_size", type=int, default=8)
    ap.add_argument("--time_budget_min", type=float, default=48.0,
                    help="whole run (load+train+eval+save) must end within this many minutes")
    ap.add_argument("--no_grad_ckpt", action="store_true", help="faster, more memory (micro batch 4 on 24 GB)")
    ap.add_argument("--no_eval_before", action="store_true", help="skip the epoch-0 val row")
    ap.add_argument("--no_quant", action="store_true", help="no 4-bit (CPU smoke tests with a tiny model only)")
    ap.add_argument("--max_steps", type=int, default=0, help="dry-run: stop after N optimizer steps")
    ap.add_argument("--limit", type=int, default=0, help="dry-run: first N rows of train and val")
    ap.add_argument("--ignore_phase", action="store_true", help="do not check ~/hw/PHASE == train")
    ap.add_argument("--download_only", action="store_true", help="download model + tokenizer, then exit")
    ap.add_argument("--plot_only", action="store_true", help="redraw curves.png from the CSV files in out_dir")
    a = ap.parse_args(argv)
    a.dry_run = bool(a.max_steps or a.limit)
    if a.out_dir is None:
        a.out_dir = DRYRUN_DIR if a.dry_run else os.path.join(a.results_dir, "train")
    if a.data_dir is None:
        a.data_dir = os.path.join(a.results_dir, "train")
    return a


# ----------------------------------------------------------------------------- data
def load_rows(path: Path, split: str, limit: int) -> list[dict]:
    rows = [json.loads(line) for line in open(path, encoding="utf-8") if line.strip()]
    for r in rows:  # split rule of problem.md section 2
        i = int(r["id"])
        if i % 10 == 9:
            raise SystemExit(f"{path}: row {i} has i mod 10 = 9 (forbidden)")
        if (split == "train" and i % 10 > 7) or (split == "val" and i % 10 != 8):
            raise SystemExit(f"{path}: row {i} is not in the {split} pool")
        if "messages" not in r:
            r["messages"] = build_messages(r["instruction"]) + [{"role": "assistant", "content": r["target"]}]
        if r["messages"][0]["content"] != SYSTEM_PROMPT:
            raise SystemExit(f"{path}: row {i} system prompt differs from ai/common/prompt.py")
    return rows[:limit] if limit else rows


def build_example(tok, messages, max_len: int):
    """Token ids + labels; labels = -100 everywhere except assistant replies (incl. <|im_end|>)."""
    full = tok.apply_chat_template(messages, tokenize=False)
    spans = []
    for i, m in enumerate(messages):
        if m["role"] != "assistant":
            continue
        start = len(tok.apply_chat_template(messages[:i], tokenize=False, add_generation_prompt=True))
        end = len(tok.apply_chat_template(messages[:i + 1], tokenize=False))
        if not full.startswith(tok.apply_chat_template(messages[:i + 1], tokenize=False)):
            raise RuntimeError("chat template is not prefix-stable")
        spans.append((start, end))
    enc = tok(full, return_offsets_mapping=True, add_special_tokens=False)
    ids = enc["input_ids"][:max_len]
    labels = [tid if any(a <= s < b for a, b in spans) else -100
              for tid, (s, _e) in zip(ids, enc["offset_mapping"][:max_len])]
    return {"input_ids": ids, "labels": labels}


def collate(items, pad_id, torch):
    n = max(len(b["input_ids"]) for b in items)
    ids = torch.full((len(items), n), pad_id, dtype=torch.long)
    lab = torch.full((len(items), n), -100, dtype=torch.long)
    att = torch.zeros((len(items), n), dtype=torch.long)
    for k, b in enumerate(items):
        L = len(b["input_ids"])
        ids[k, :L] = torch.tensor(b["input_ids"])
        lab[k, :L] = torch.tensor(b["labels"])
        att[k, :L] = 1
    return {"input_ids": ids, "labels": lab, "attention_mask": att}


def make_batches(lengths, global_bs, world, epoch):
    """Seeded shuffle, then sort inside chunks by length (less padding), then shuffle the batches."""
    g = random.Random(SEED + epoch)
    idx = list(range(len(lengths)))
    g.shuffle(idx)
    chunk = global_bs * 32
    batches = []
    for s in range(0, len(idx), chunk):
        c = sorted(idx[s:s + chunk], key=lambda i: lengths[i])
        batches += [c[j:j + global_bs] for j in range(0, len(c), global_bs)]
    g.shuffle(batches)
    return [b for b in batches if len(b) >= world]   # every rank gets >= 1 item


# ----------------------------------------------------------------------------- outputs
class CsvLog:
    def __init__(self, path: Path, header):
        self.f = open(path, "w", newline="", encoding="utf-8")
        self.w = csv.writer(self.f)
        self.w.writerow(header)
        self.f.flush()

    def row(self, values):
        self.w.writerow(values)
        self.f.flush()
        os.fsync(self.f.fileno())


def deterministic_targz(src_dir: Path, dst: Path, arc_root: str = "adapter"):
    """tar.gz with fixed mtime/owner/order so the same adapter always gives the same sha256."""
    dst.parent.mkdir(parents=True, exist_ok=True)
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w", format=tarfile.PAX_FORMAT) as tar:
        for p in sorted(src_dir.rglob("*")):
            if not p.is_file():
                continue
            data = p.read_bytes()
            ti = tarfile.TarInfo(f"{arc_root}/{p.relative_to(src_dir).as_posix()}")
            ti.size, ti.mtime, ti.mode, ti.uid, ti.gid, ti.uname, ti.gname = len(data), 0, 0o644, 0, 0, "", ""
            tar.addfile(ti, io.BytesIO(data))
    with open(dst, "wb") as raw, gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as gz:
        gz.write(buf.getvalue())


def plot_curves(out_dir: Path, best=None):
    """curves.png: train loss per optimizer step (raw + EMA) and validation loss per epoch, one loss axis."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    def read(p):
        with open(p, encoding="utf-8") as f:
            return list(csv.DictReader(f))
    tr = read(out_dir / "train-log.csv")
    va = read(out_dir / "val-log.csv") if (out_dir / "val-log.csv").exists() else []
    n_val = ""
    if (out_dir / "train-config.json").exists():
        n_val = f" ({json.loads((out_dir / 'train-config.json').read_text()).get('n_val', '')} rows)"
    ink, ink2, muted, grid, axis, surf = "#0b0b0b", "#52514e", "#898781", "#e1e0d9", "#c3c2b7", "#fcfcfb"
    c_train, c_val = "#2a78d6", "#eb6834"
    fig, ax = plt.subplots(figsize=(10, 5.6), dpi=120)
    fig.patch.set_facecolor(surf)
    ax.set_facecolor(surf)
    xmax = 1
    if tr:
        xs = [int(r["step"]) for r in tr]
        ys = [float(r["train_loss"]) for r in tr]
        xmax = max(xmax, xs[-1])
        ax.plot(xs, ys, color=c_train, lw=1, alpha=0.3)
        ema, sm = None, []
        for y in ys:
            ema = y if ema is None else 0.9 * ema + 0.1 * y
            sm.append(ema)
        ax.plot(xs, sm, color=c_train, lw=2, label="train loss per step (thin) · EMA 0.9 (thick)")
        ax.annotate(f"train {sm[-1]:.3f}", (xs[-1], sm[-1]), xytext=(8, 0), textcoords="offset points",
                    va="center", ha="left", color=ink2, fontsize=9)
    if va:
        vx = [int(r["step"]) for r in va]
        vy = [float(r["val_loss"]) for r in va]
        xmax = max(xmax, vx[-1])
        ax.plot(vx, vy, color=c_val, lw=2, marker="o", ms=8, markeredgecolor=surf, markeredgewidth=2,
                label=f"validation loss{n_val}", zorder=4)
        for r, x, y in zip(va, vx, vy):   # label every epoch point (few points: one per epoch)
            ax.annotate(f"ep {float(r['epoch']):g}\n{y:.3f}", (x, y), xytext=(0, -14), textcoords="offset points",
                        ha="center", va="top", color=ink2, fontsize=8)
        if best is not None:
            ax.scatter([best["step"]], [best["val_loss"]], s=280, facecolors="none", edgecolors=ink, lw=1.5,
                       zorder=5, label=f"selected adapter (step {best['step']}, epoch {best['epoch']:g})")
    ax.set_xlim(-0.02 * xmax, xmax * 1.12)
    ax.margins(y=0.18)
    ax.set_xlabel("optimizer step", color=ink2)
    ax.set_ylabel("cross-entropy loss (assistant tokens)", color=ink2)
    ax.set_title(f"QLoRA Qwen3-4B-Instruct-2507 · SupportTriage · {TAG}", color=ink, loc="left", fontsize=12, pad=12)
    ax.grid(color=grid, lw=0.8)
    ax.tick_params(colors=muted)
    for sp in ("top", "right"):
        ax.spines[sp].set_visible(False)
    for sp in ("left", "bottom"):
        ax.spines[sp].set_color(axis)
    leg = ax.legend(frameon=False, loc="upper center", bbox_to_anchor=(0.5, -0.13), ncol=3, fontsize=9)
    for t in leg.get_texts():
        t.set_color(ink2)
    fig.tight_layout()
    fig.savefig(out_dir / "curves.png", facecolor=surf)
    plt.close(fig)


# ----------------------------------------------------------------------------- main
def main(argv=None):
    a = parse_args(argv)
    out_dir = Path(a.out_dir)
    if a.plot_only:
        plot_curves(out_dir)
        print(f"wrote {out_dir / 'curves.png'}")
        return 0

    import numpy as np
    import torch
    import torch.distributed as dist
    from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
    from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training

    if a.download_only:
        from huggingface_hub import snapshot_download
        p = snapshot_download(a.model, allow_patterns=["*.json", "*.safetensors", "*.txt", "*.model", "merges.txt"])
        print(f"downloaded {a.model} -> {p}")
        return 0

    world = int(os.environ.get("WORLD_SIZE", "1"))
    rank = int(os.environ.get("RANK", "0"))
    local_rank = int(os.environ.get("LOCAL_RANK", "0"))
    is_main = rank == 0
    use_cuda = torch.cuda.is_available()
    if use_cuda:
        torch.cuda.set_device(local_rank)
        device = torch.device("cuda", local_rank)
    else:
        if not a.no_quant:
            raise SystemExit("CUDA not available: 4-bit QLoRA needs a GPU (use --no_quant only for CPU smoke tests)")
        device = torch.device("cpu")
    if world > 1:
        dist.init_process_group("nccl" if use_cuda else "gloo")

    def log(*msg):
        if is_main:
            print(f"[{ts_utc()} +{time.time() - T_START:6.0f}s]", *msg, flush=True)

    def all_sum(x: float) -> float:
        if world == 1:
            return float(x)
        t = torch.tensor([float(x)], dtype=torch.float64, device=device)
        dist.all_reduce(t)
        return float(t.item())

    def barrier():
        if world > 1:
            dist.barrier()

    # phase guard: train-log rows must fall inside phase `train`
    phase_file = Path(os.environ.get("HW_PHASE_FILE", os.path.expanduser("~/hw/PHASE")))
    if not a.dry_run and not a.ignore_phase and phase_file.exists():
        ph = phase_file.read_text().strip()
        if ph != "train":
            raise SystemExit(f"{phase_file} = '{ph}', run `echo train > {phase_file}` first (or --ignore_phase)")

    if a.batch_size % (a.micro_batch_size * world):
        mb = max(1, a.batch_size // world)
        while a.batch_size % (mb * world):
            mb -= 1
        log(f"micro_batch_size {a.micro_batch_size} -> {mb} so that batch_size {a.batch_size} splits over {world} GPU")
        a.micro_batch_size = mb
    grad_accum = a.batch_size // (a.micro_batch_size * world)

    random.seed(SEED)
    np.random.seed(SEED)
    torch.manual_seed(SEED)
    if use_cuda:
        torch.cuda.manual_seed_all(SEED)

    if is_main:
        out_dir.mkdir(parents=True, exist_ok=True)
        for stale in ("adapter", "weights"):
            shutil.rmtree(out_dir / stale, ignore_errors=True)
        for stale in ("curves.png", "model-card.json"):
            (out_dir / stale).unlink(missing_ok=True)
    barrier()

    # ---------------- data
    tok = AutoTokenizer.from_pretrained(a.model)
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    data_dir = Path(a.data_dir)
    train_rows = load_rows(data_dir / "train.jsonl", "train", a.limit)
    val_rows = load_rows(data_dir / "val.jsonl", "val", a.limit)
    train_items = [build_example(tok, r["messages"], a.max_seq_len) for r in train_rows]
    val_items = [build_example(tok, r["messages"], a.max_seq_len) for r in val_rows]
    for name, items in (("train", train_items), ("val", val_items)):
        empty = sum(1 for x in items if not any(l != -100 for l in x["labels"][1:]))
        if empty:
            raise SystemExit(f"{empty} {name} rows lost all assistant tokens; raise --max_seq_len")
    lengths = [len(x["input_ids"]) for x in train_items]
    n_tok = sum(lengths)
    log(f"train={len(train_items)} val={len(val_items)} tokens/epoch={n_tok} "
        f"len mean={n_tok / len(lengths):.0f} max={max(lengths)} · world={world} micro={a.micro_batch_size} "
        f"accum={grad_accum} global_batch={a.batch_size}")

    # ---------------- model
    if a.no_quant:
        model = AutoModelForCausalLM.from_pretrained(a.model, dtype=torch.float32)
        model.to(device)
        if not a.no_grad_ckpt:
            model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={"use_reentrant": False})
            model.enable_input_require_grads()
    else:
        if not torch.cuda.is_bf16_supported():
            raise SystemExit("GPU without bf16 support")
        bnb = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_use_double_quant=True,
                                 bnb_4bit_compute_dtype=torch.bfloat16)
        model = AutoModelForCausalLM.from_pretrained(a.model, quantization_config=bnb, dtype=torch.bfloat16,
                                                     device_map={"": local_rank})
        model = prepare_model_for_kbit_training(
            model, use_gradient_checkpointing=not a.no_grad_ckpt,
            gradient_checkpointing_kwargs={"use_reentrant": False})
    model.config.use_cache = False
    torch.manual_seed(SEED)   # identical LoRA init on every rank
    lora = LoraConfig(r=a.lora_rank, lora_alpha=a.lora_alpha, lora_dropout=a.lora_dropout, bias="none",
                      task_type="CAUSAL_LM", target_modules=TARGET_MODULES)
    model = get_peft_model(model, lora)
    trainable = [p for p in model.parameters() if p.requires_grad]
    n_trainable = sum(p.numel() for p in trainable)
    log(f"trainable params {n_trainable:,}")
    ddp_model = model
    if world > 1:
        from torch.nn.parallel import DistributedDataParallel as DDP
        ddp_model = DDP(model, device_ids=[local_rank] if use_cuda else None, find_unused_parameters=False)
    amp = torch.autocast("cuda", dtype=torch.bfloat16) if use_cuda else contextlib.nullcontext()

    steps_per_epoch = len(make_batches(lengths, a.batch_size, world, 0))   # 1 global batch = 1 optimizer step
    total_steps = steps_per_epoch * a.epochs
    if a.max_steps:
        total_steps = min(total_steps, a.max_steps)
    warmup = min(a.warmup_steps, max(1, total_steps // 10))

    def lr_at(step):  # step = 0-based index of the optimizer step about to run
        if step < warmup:
            return a.lr * (step + 1) / warmup
        prog = (step - warmup) / max(1, total_steps - warmup)
        return a.lr * (a.min_lr_ratio + (1 - a.min_lr_ratio) * 0.5 * (1 + math.cos(math.pi * min(1.0, prog))))

    opt = torch.optim.AdamW(trainable, lr=a.lr, weight_decay=a.weight_decay, betas=(0.9, 0.999), eps=1e-8)

    # ---------------- config (written now, completed at the end)
    gpu_name = torch.cuda.get_device_name(local_rank) if use_cuda else "cpu"
    import peft
    import transformers
    config = {
        "tag": TAG, "base_model": a.model, "method": "qlora" if not a.no_quant else "lora", "seed": SEED,
        "epochs": a.epochs, "batch_size": a.batch_size, "learning_rate": a.lr, "lora_rank": a.lora_rank,
        "gpus": world, "selected_checkpoint": None,
        "lora_alpha": a.lora_alpha, "lora_dropout": a.lora_dropout, "target_modules": TARGET_MODULES,
        "quantization": None if a.no_quant else "bitsandbytes 4-bit NF4, double quant, bf16 compute",
        "micro_batch_size": a.micro_batch_size, "grad_accum": grad_accum, "max_seq_len": a.max_seq_len,
        "optimizer": "AdamW", "weight_decay": a.weight_decay, "warmup_steps": warmup,
        "lr_scheduler": f"linear warmup + cosine to {a.min_lr_ratio} x lr", "max_grad_norm": 1.0,
        "gradient_checkpointing": not a.no_grad_ckpt, "loss_on": "assistant tokens only (token-weighted mean)",
        "val_metric": "val_loss (validation 800 rows, assistant tokens)", "selection": "lowest val_loss, epoch > 0",
        "time_budget_min": a.time_budget_min, "steps_per_epoch": steps_per_epoch, "planned_steps": total_steps,
        "n_train": len(train_items), "n_val": len(val_items), "train_tokens_per_epoch": n_tok,
        "system_prompt_sha256": prompt_sha256(), "gpu_name": gpu_name, "dry_run": a.dry_run,
        "versions": {"torch": torch.__version__, "transformers": transformers.__version__, "peft": peft.__version__},
    }

    def write_config():
        if is_main:
            (out_dir / "train-config.json").write_text(json.dumps(config, indent=2) + "\n", encoding="utf-8")
    write_config()

    train_log = CsvLog(out_dir / "train-log.csv", TRAIN_LOG_HEADER) if is_main else None
    val_log = CsvLog(out_dir / "val-log.csv", VAL_LOG_HEADER) if is_main else None
    train_hist, val_hist = [], []
    best = None
    adapter_dir = out_dir / "adapter"

    def evaluate():
        model.eval()
        shard = sorted(range(rank, len(val_items), world), key=lambda i: len(val_items[i]["input_ids"]))
        tot = cnt = 0.0
        with torch.no_grad():
            for s in range(0, len(shard), a.eval_batch_size):
                b = collate([val_items[i] for i in shard[s:s + a.eval_batch_size]], tok.pad_token_id, torch)
                b = {k: v.to(device) for k, v in b.items()}
                with amp:
                    out = model(**b)
                n = int((b["labels"][:, 1:] != -100).sum())
                tot += float(out.loss.float()) * n
                cnt += n
        model.train()
        return all_sum(tot) / all_sum(cnt)

    def do_eval(step, epoch_value):
        nonlocal best
        t = time.time()
        vl = evaluate()
        row = {"epoch": round(epoch_value, 4), "step": step, "val_loss": vl}
        val_hist.append(row)
        if is_main:
            val_log.row([TAG, ts_utc(), f"{row['epoch']:g}", step, f"{vl:.6f}", f"{vl:.6f}"])
        improved = step > 0 and (best is None or vl < best["val_loss"])
        if improved:
            best = dict(row)
            if is_main:
                shutil.rmtree(adapter_dir, ignore_errors=True)
                model.save_pretrained(str(adapter_dir))
            barrier()
        log(f"eval epoch={row['epoch']:g} step={step} val_loss={vl:.4f}{' *best' if improved else ''} "
            f"({time.time() - t:.0f}s)")
        return time.time() - t

    eval_seconds = 0.0
    if not a.no_eval_before:
        eval_seconds = do_eval(0, 0.0)

    # ---------------- train
    budget_s = a.time_budget_min * 60
    save_reserve_s = 90.0
    step = 0
    stopped_by = "epochs"
    step_times = []
    t_loop = time.time()
    model.train()
    for epoch in range(a.epochs):
        batches = make_batches(lengths, a.batch_size, world, epoch)
        for gbatch in batches:
            # stop before a step that would not leave time for the final eval + save
            est_step = (sum(step_times[-20:]) / len(step_times[-20:])) if step_times else 0.0
            need = est_step + max(eval_seconds, 30.0) * 1.3 + save_reserve_s
            stop = 1.0 if (time.time() - T_START) + need > budget_s else 0.0
            if all_sum(stop) > 0:
                stopped_by = "time_budget"
                break
            if a.max_steps and step >= a.max_steps:
                stopped_by = "max_steps"
                break
            t_step = time.time()
            lr = lr_at(step)
            for gparam in opt.param_groups:
                gparam["lr"] = lr
            mine = gbatch[rank::world]   # same global batch whatever the number of GPUs
            group = [collate([train_items[i] for i in mine[j:j + a.micro_batch_size]], tok.pad_token_id, torch)
                     for j in range(0, len(mine), a.micro_batch_size)]
            n_local = sum(int((mb["labels"][:, 1:] != -100).sum()) for mb in group)
            n_global = all_sum(n_local)
            loss_sum = 0.0
            for j, mb in enumerate(group):
                mb = {kk: v.to(device) for kk, v in mb.items()}
                n_mb = int((mb["labels"][:, 1:] != -100).sum())
                sync = contextlib.nullcontext() if (world == 1 or j == len(group) - 1) else ddp_model.no_sync()
                with sync:
                    with amp:
                        out = ddp_model(**mb)
                    # token-weighted mean over the whole optimizer step (DDP averages grads over ranks)
                    (out.loss * (n_mb * world / n_global)).backward()
                loss_sum += float(out.loss.detach().float()) * n_mb
            torch.nn.utils.clip_grad_norm_(trainable, 1.0)
            opt.step()
            opt.zero_grad(set_to_none=True)
            step += 1
            train_loss = all_sum(loss_sum) / n_global
            step_times.append(time.time() - t_step)
            ep = step / steps_per_epoch
            mem = int(torch.cuda.memory_reserved(device) / 2**20) if use_cuda else 0
            train_hist.append({"step": step, "epoch": ep, "train_loss": train_loss, "lr": lr})
            if is_main:
                train_log.row([TAG, ts_utc(), step, f"{ep:.4f}", f"{train_loss:.6f}", f"{lr:.6e}", mem])
            if step == 1 or step % 10 == 0:
                rate = (time.time() - t_loop) / step
                log(f"step {step}/{total_steps} ep={ep:.3f} loss={train_loss:.4f} lr={lr:.2e} mem={mem}MB "
                    f"{rate:.2f}s/step eta_epoch={rate * (steps_per_epoch - step % steps_per_epoch) / 60:.1f}min")
        else:
            eval_seconds = do_eval(step, float(epoch + 1)) if step else eval_seconds
            continue
        break
    if not val_hist or val_hist[-1]["step"] != step:
        do_eval(step, step / steps_per_epoch)
    loop_seconds = time.time() - t_loop

    # ---------------- finish (main process writes)
    if best is None:   # e.g. no step ran: keep last state so downstream still has an adapter
        best = dict(val_hist[-1])
        if is_main:
            model.save_pretrained(str(adapter_dir))
    barrier()
    if is_main:
        train_log.f.close()
        val_log.f.close()
        tar_path = out_dir / "weights" / "adapter.tar.gz"
        deterministic_targz(adapter_dir, tar_path)
        train_seconds = round(time.time() - T_START, 1)
        config.update({"selected_checkpoint": f"step-{best['step']} (epoch {best['epoch']:g}, "
                                              f"val_loss {best['val_loss']:.4f}) -> adapter/",
                       "epochs_completed": round(step / steps_per_epoch, 4), "total_steps": step,
                       "stopped_by": stopped_by, "train_seconds": train_seconds,
                       "loop_seconds": round(loop_seconds, 1),
                       "peak_gpu_mem_mb": int(torch.cuda.max_memory_reserved(device) / 2**20) if use_cuda else 0})
        write_config()
        card = {
            "tag": TAG, "base_model": a.model, "train_seconds": train_seconds, "best_epoch": best["epoch"],
            "best_step": best["step"], "best_val_loss": round(best["val_loss"], 6),
            "val_loss_before": round(val_hist[0]["val_loss"], 6) if val_hist and val_hist[0]["step"] == 0 else None,
            "method": config["method"], "lora_rank": a.lora_rank, "seed": SEED,
            "serve": "vllm serve Qwen/Qwen3-4B-Instruct-2507 --enable-lora "
                     f"--max-lora-rank {max(16, a.lora_rank)} --lora-modules trained=<adapter dir>",
            "files": [{"name": "adapter.tar.gz", "sha256": sha256_file(tar_path), "bytes": tar_path.stat().st_size}],
            "adapter_files": [{"name": p.name, "sha256": sha256_file(p), "bytes": p.stat().st_size}
                              for p in sorted(adapter_dir.iterdir()) if p.is_file()],
        }
        (out_dir / "model-card.json").write_text(json.dumps(card, indent=2) + "\n", encoding="utf-8")
        plot_curves(out_dir, best)
        log("DONE " + json.dumps({"stopped_by": stopped_by, "steps": step, "best": best,
                                  "train_seconds": train_seconds, "adapter_tar_sha256": card["files"][0]["sha256"],
                                  "out_dir": str(out_dir)}))
    barrier()
    if world > 1:
        dist.destroy_process_group()
    return 0


if __name__ == "__main__":
    sys.exit(main())
