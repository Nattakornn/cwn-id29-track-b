# ai/train · Data prep + QLoRA (B09)

Problem 5 · track B · `STUDENT_TAG=hw-29b-axq9g1` · `SEED=4244117970` (= `int(sha256("axq9g1jdl41z")[:8], 16)`)

| File | What it does |
|---|---|
| `prepare_data.py` | M1: downloads `bitext/Bitext-customer-support-llm-chatbot-training-dataset` (HF_TOKEN read from the environment), splits rows by i mod 10, selects train 8,000 / val 800 with `sorted(random.Random(SEED).sample(...))`, then writes `split.json`, `DATA-CARD.md`, `train.jsonl`, `val.jsonl` and `prompt.md` |
| `train_qlora.py` | M2: QLoRA training of `Qwen/Qwen3-4B-Instruct-2507` in 4-bit NF4. Loss is computed only on assistant tokens. It stops by itself before 50 minutes. It writes `train-log.csv`, `val-log.csv`, `train-config.json`, `model-card.json`, `curves.png`, `adapter/` and `weights/adapter.tar.gz` |
| `../common/prompt.py` | System prompt (11 categories, 27 intents) and message format. The text matches DESIGN.md 5.5 / `web/lib/prompt.ts` exactly. `--write-md` writes `prompt.md`; `--check-ts web/lib/prompt.ts` compares it with the web copy |
| `../common/metrics.py` | `macro_f1_category`, `acc_intent` and `json_valid_pct` as in problem.md section 6, plus `parse_answer_text` |
| `../common/test_metrics.py` | Unit tests, including the 6-message example (0.656 / 50.0 / 100.0) |
| `requirements.txt` | Python packages (torch comes from the image) |

All outputs go to `$RESULTS_DIR/train/`. `RESULTS_DIR` defaults to `/root/hw/results`.

## Run on the rented machine (2 GPUs)

```bash
cd ~/hw/app
pip install -r ai/train/requirements.txt
python3 -m unittest ai/common/test_metrics.py

echo setup > ~/hw/PHASE
export HF_TOKEN=...                       # type it in the shell; never write it to a file
python3 ai/train/prepare_data.py          # split.json DATA-CARD.md train.jsonl val.jsonl prompt.md
python3 ai/train/train_qlora.py --download_only           # fetch the ~8 GB of weights before phase train
python3 ai/train/train_qlora.py --max_steps 2 --limit 16  # dry-run -> /tmp/hw-dryrun/train (results/ untouched)

echo train > ~/hw/PHASE                   # the script refuses to start if PHASE != train
torchrun --standalone --nproc_per_node 2 ai/train/train_qlora.py 2>&1 | tee ~/train.out
# 1 GPU instead: python3 ai/train/train_qlora.py
ls -la ~/hw/results/train/weights/adapter.tar.gz     # Release asset; its sha256 is in model-card.json
```

Then serve with `vllm serve Qwen/Qwen3-4B-Instruct-2507 --enable-lora --max-lora-rank 16 --lora-modules trained=$RESULTS_DIR/train/adapter`.

## Defaults (recorded in `train-config.json`)

| Setting | Value |
|---|---|
| method | `qlora`: bitsandbytes 4-bit NF4, double quant, bf16 compute, gradient checkpointing |
| LoRA | `lora_rank` 16 · alpha 32 · dropout 0.05 · q,k,v,o,gate,up,down. Rank 16 fits vLLM's default `--max-lora-rank 16` |
| batch | `batch_size` 16 per optimizer step across all GPUs (micro 8 per GPU; 1 GPU → accumulation 2, 2 GPUs → 1). The same global batches are used whatever the GPU count |
| optimizer | AdamW · `learning_rate` 2e-4 · warmup 20 steps · cosine down to 0.1×lr · grad clip 1.0 |
| epochs | 2 (500 steps per epoch) · `max_seq_len` 768 (the longest example is about 330 tokens, so nothing is truncated) |
| selection | Lowest val loss with epoch > 0. That adapter is saved to `adapter/` (`selected_checkpoint`) |
| time guard | `--time_budget_min 48`, counted from script start. Before each step it checks that the final eval + save still fit, so the whole run ends before 50 minutes |

Size: about 321 tokens per example (the system prompt is about 235 of them), so about 2.6 M tokens per epoch. Expected speed: 1 epoch in roughly 20–40 minutes on one 24 GB GPU (4090 to 3090 class), and about half that with 2-GPU DDP. If the guard stops training mid-epoch, `val-log.csv` gets an extra row at the fractional epoch, and `stopped_by` in `train-config.json` shows why it stopped. To fit 1 epoch on one slow GPU, use `--no_grad_ckpt --micro_batch_size 4` (faster, uses more memory) or `--epochs 1`.

## Log formats

- `train-log.csv`: `tag,ts_utc,step,epoch,train_loss,lr,gpu_mem_mb`. One row per optimizer step. `ts_utc` is ISO UTC with milliseconds and `Z`. `gpu_mem_mb` = `torch.cuda.memory_reserved()` on rank 0. `train_loss` is the token-weighted mean over the whole global batch.
- `val-log.csv`: `tag,ts_utc,epoch,step,val_loss,val_metric`. The epoch 0 row is measured before training, then one row per epoch. `val_metric` = val loss on the 800 validation rows (assistant tokens).
- `model-card.json`: `tag`, `base_model`, `train_seconds` (whole run), `best_epoch`, and `files` = `[{name: adapter.tar.gz, sha256, bytes}]`. The tar.gz is deterministic: the same adapter always gives the same sha256.
- `python3 ai/train/train_qlora.py --plot_only` redraws `curves.png` from the CSV files.

Do not commit `adapter/`, `weights/`, `train.jsonl` or `val.jsonl` if the repo size matters. The Release carries `adapter.tar.gz`.
