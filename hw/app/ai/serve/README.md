# SupportTriage · Serving แทร็ก B

รันจาก `/root/hw/app` บน Ubuntu เครื่องเช่า 2 GPU ในฐานะ root เปิดให้เว็บเข้าถึงเฉพาะพอร์ต 8080 ของ NGINX ส่วน vLLM ฟังที่ loopback เท่านั้น

| โหมด | คำสั่ง | GPU → พอร์ต | `--max-num-seqs` ต่อ replica | คอนฟิก |
|---|---|---|---:|---|
| c1 | `ai/serve/start_c1.sh` | 0 → 8001 | 1 | `nginx_c1.conf` |
| c2 | `ai/serve/start_c2.sh` | 0 → 8001 | 256 | `nginx_c2.conf` |
| c3 | `ai/serve/switch_config.sh c3` | 0 → 8001, 1 → 8002 | 256 | `nginx.conf` |

`switch_config.sh c1|c2|c3` ตรวจคอนฟิก หยุด replica เดิม รอ GPU ว่าง แล้วเรียก `start_c3.sh` ตามโหมดนั้น ขณะสลับให้หยุดส่งคำขอจนเห็นข้อความ `ready` เพราะ NGINX ยังทำงานแต่ upstream กำลังเริ่มใหม่ ค่าปริยาย `START_TIMEOUT=1200` วินาที

ทุกโหมดใช้ `Qwen/Qwen3-4B-Instruct-2507` และตัวเลือกเดียวกันใน launcher เดิม

```text
--served-model-name baseline --enable-lora --lora-modules trained=<ADAPTER_DIR>
--max-lora-rank <lora_rank> --max-logprobs 5 --gpu-memory-utilization 0.90 --max-model-len 4096
```

เลือก `model=baseline` เพื่อวัดโมเดลฐาน หรือ `model=trained` เพื่อใช้ LoRA โดยไม่ต้องรีสตาร์ต ค่า `lora_rank` ใน `train-config.json` ต้องตรงกับ `r` ใน `adapter_config.json`

## เตรียมเครื่องและ API key

ใช้ Python 3.11 แยก environment ของ serving ออกจาก training เพราะการติดตั้ง vLLM อาจดึง Transformers 5 และเปลี่ยนชุด PyTorch ช่วงเทรนใช้ `warmup_steps` และอย่าตั้ง `HF_HUB_OFFLINE=1`

```bash
cd /root/hw/app
apt-get update && apt-get install -y nginx curl procps util-linux
python3.11 -m venv /root/venv-serve
source /root/venv-serve/bin/activate
python -m pip install vllm aiohttp
python -m pip check
nvidia-smi
read -rsp 'AI_API_KEY: ' AI_API_KEY && echo
export AI_API_KEY
ai/serve/make_api_key_conf.sh
export ADAPTER_DIR=/root/hw/results/train/adapter
export TRAIN_CONFIG=/root/hw/results/train/train-config.json
```

ใช้ Bearer token แบบสุ่ม เช่น hex จากตัวจัดการรหัสผ่าน และกำหนดค่าเดียวกันที่เว็บกับ loadgen สคริปต์เขียน `/etc/nginx/hw_api_key.conf` แบบ atomic สิทธิ์ 0600 เก็บไฟล์นี้นอก Git หลีกเลี่ยง `nginx -T` และ shell tracing ที่แสดงคีย์ เมื่อเปลี่ยนคีย์ให้เริ่มโหมดใหม่

`ADAPTER_DIR` ชี้ไปยังโฟลเดอร์ที่ได้จากการเทรนหรือแตก `weights/adapter.tar.gz` แล้ว หากเรียก `start_c3.sh` โดยตรงให้ export ตัวแปรนี้ก่อน เพราะ launcher เดิมค้นใต้ `weights/` โดยปริยาย

## วัดผลบนเครื่องเช่า

เปิด recorder ตามคู่มือก่อนเริ่มงาน รันแต่ละช่วงเมื่อข้อมูลพร้อมและตรวจว่าคำสั่งก่อนหน้าสำเร็จ ใช้ environment เดิมตลอดการวัด ทุกคำขอวัดผลผ่าน `http://127.0.0.1:8080` พร้อม Bearer token

```bash
echo eval > ~/hw/PHASE
ai/serve/switch_config.sh c3
python ai/eval/eval_val.py
python ai/eval/eval_hidden.py

echo serve > ~/hw/PHASE
# ตั้ง AI_BASE_URL ฝั่งเว็บให้ตรงกับพอร์ตที่แมปไป 8080 แล้วทดสอบ E2E

(
    set -e
    echo load > ~/hw/PHASE
    for mode in c1 c2 c3; do
        ai/serve/switch_config.sh "$mode"
        python ai/loadgen/loadgen.py --config "$mode"
    done
    echo failover > ~/hw/PHASE
    python ai/loadgen/loadgen.py --config failover
    python ai/loadgen/summarize.py
    ai/serve/stop_all.sh
)
```

ช่วง load ไล่ N จาก 1 ถึง 512 แบบเพิ่มสองเท่า อุ่นเครื่อง 10 วินาทีแล้ววัด 60 วินาทีต่อขั้น หยุดเมื่อไม่ผ่าน SLO สองขั้นติดกันหรือครบทุกขั้น ช่วง failover ให้ loadgen หยุดเฉพาะกลุ่ม 8002 ที่วินาที 30 และเปิดคืนหลังครบ 90 วินาที ห้ามสลับโหมดหรือใช้ `stop_all.sh` ระหว่างนั้น

NGINX ใช้ `least_conn`, `max_fails=1`, `fail_timeout=30s`, `proxy_buffering off` และ `proxy_next_upstream error timeout non_idempotent` ตรวจผลจาก `X-Request-Id` และ `X-Upstream` เทียบกับ `nginx_access.log` รูปแบบ `hw` ลงท้ายด้วย `hw-29b-axq9g1` เมื่อมีการลองซ้ำให้เก็บทุกที่อยู่ตาม header

ไฟล์ `nginx*.conf` ที่นี่ตรงกับคอนฟิกที่ launcher สร้าง คอนฟิกที่ใช้จริงและล็อก `nginx_access.log`, `nginx_error.log`, `vllm_8001.log`, `vllm_8002.log` อยู่ใน `/root/hw/results/serving/` ห้ามตัดหรือหมุนล็อกตลอดการวัด

## หยุดและตรวจสอบ

`ai/serve/stop_all.sh` ปิด NGINX ของงานและกลุ่ม process ตาม PID ใน `/run/supporttriage/` ใช้ `--keep-nginx` เมื่อต้องการหยุดเฉพาะโมเดล หลัง 10 วินาทีจะบังคับปิดกลุ่มที่ค้างและ `VLLM::EngineCore` ที่มีเครื่องหมายของงานนี้ สคริปต์รอจน `nvidia-smi` ไม่พบ compute process และแต่ละ GPU ใช้หน่วยความจำไม่เกิน `GPU_IDLE_MIB` (ปริยาย 512 MiB) หากเกิน `STOP_TIMEOUT` (ปริยาย 90 วินาที) ให้ตรวจ GPU และ PID ที่ค้างก่อนเทรนหรือเปิดใหม่ งานอื่นหรือ process ที่ระบุเจ้าของไม่ได้จะไม่ถูกปิดอัตโนมัติ

ตรวจแผนบน CPU โดยไม่แตะบริการ ไฟล์คีย์ หรือ GPU ได้ด้วยคำสั่งเหล่านี้

```bash
for mode in c1 c2 c3; do ai/serve/switch_config.sh "$mode" --dry-run; done
AI_API_KEY=cpu-test-only ai/serve/make_api_key_conf.sh --dry-run
ai/serve/stop_all.sh --dry-run
```
