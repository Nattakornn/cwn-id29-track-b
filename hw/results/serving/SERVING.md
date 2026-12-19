# SERVING · SupportTriage แทร็ก B · `hw-29b-axq9g1`

ขั้น C5 · เครื่อง Vast.ai `66806736` (2 × RTX 4090 24 GB) · vLLM 0.35.0 (venv แยกจากตอนเทรน `/root/venv-serve`) · ทุกคำขอผ่าน NGINX `127.0.0.1:8080` พร้อม Bearer token · ตัวเลขมาจาก `summary.json` ที่ `ai/loadgen/summarize.py` คำนวณจาก `loadgen_raw.jsonl` (นิยามเดียวกับ hw_checker)

## 1 · ค่าที่ใช้จริง

| รายการ | c1 | c2 | c3 |
|---|---|---|---|
| replica | 8001 (GPU 0) | 8001 (GPU 0) | 8001 (GPU 0) · 8002 (GPU 1) |
| `--max-num-seqs` ต่อ replica | 1 | 256 | 256 |
| ไฟล์ NGINX | `nginx_c1.conf` | `nginx_c2.conf` | `nginx.conf` |

- vLLM ทุกโหมด: `Qwen/Qwen3-4B-Instruct-2507` · `--served-model-name baseline --enable-lora --lora-modules trained=/root/hw/results/train/adapter --max-lora-rank 16 --max-logprobs 5 --gpu-memory-utilization 0.90 --max-model-len 4096` · loadgen เรียก `model=trained`
- NGINX: `least_conn` · `max_fails=1 fail_timeout=30s` · `proxy_buffering off` (ให้ SSE ไหลทันที) · `proxy_next_upstream error timeout non_idempotent` · `worker_connections 4096` + `worker_rlimit_nofile 65535`
- SLO ต่อขั้น: TTFT p95 ≤ 2,000 ms · speed p5 ≥ 15 token/s · error < 1 % · ขั้นละ อุ่นเครื่อง 10 s + วัด 60 s · N = 1 → 512 เพิ่มสองเท่า หยุดเมื่อไม่ผ่าน 2 ขั้นติดกัน

## 2 · ความจุ (ผู้ใช้พร้อมกันสูงสุดที่ผ่าน SLO · run = 1)

| แบบ | ความจุ | TTFT p95 ที่ความจุ | speed p5 ที่ความจุ | throughput ที่ความจุ | ขั้นแรกที่ไม่ผ่าน |
|---|---:|---:|---:|---:|---|
| c1 · 1 replica · `max-num-seqs 1` | **2** | 1,082 ms | 91.0 tok/s | 1.10 rps · 87 tok/s | N=4 · TTFT p95 3,009 ms |
| c2 · 1 replica · `max-num-seqs 256` | **256** | 767 ms | 21.4 tok/s | 68.4 rps · 5,495 tok/s | N=512 · TTFT p95 4,759 ms |
| c3 · 2 replica · 2 GPU | **512** (ผ่านทุกขั้นถึงเพดานโปรโตคอล) | 841 ms | 24.1 tok/s | 155.6 rps · 12,511 tok/s | – |

error = 0 ทุกขั้นของทั้ง 3 แบบ

รายละเอียดรายขั้น (N · TTFT p95 ms · speed p5 tok/s · rps):

- c1: 1·60·91.1·1.08 → 2·1082·91.0·1.10 → 4·3009 ✗ → 8·6564 ✗
- c2: 1·27·90.9·1.12 → 2·38·88.0·2.15 → 4·42·87.4·4.27 → 8·43·84.8·8.27 → 16·46·80.3·15.8 → 32·54·70.7·28.0 → 64·71·55.4·44.1 → 128·159·34.8·55.8 → 256·767·21.4·68.4 → 512·4759·17.8 ✗
- c3: 1·23·90.4·1.13 → 2·27·90.3·2.23 → 4·38·87.4·4.27 → 8·39·86.9·8.52 → 16·44·83.6·16.5 → 32·47·79.8·31.4 → 64·54·69.8·55.2 → 128·72·55.0·86.8 → 256·153·33.6·109.6 → 512·841·24.1·155.6

## 3 · วิเคราะห์

- **c1 → c2 (continuous batching) เพิ่มความจุจาก 2 เป็น 256 (128 เท่า)**: c1 ให้ vLLM ทำทีละคำขอ คำขอที่ 2 ขึ้นไปต้องรอคิวทั้งคำตอบ TTFT จึงโตเป็นเส้นตรงตาม N (N=4 รอ ~3 s) ส่วน c2 ให้ vLLM รวมทุกคำขอเป็น batch เดียวทุก step throughput จึงขึ้นจาก 87 เป็น 5,495 tok/s บน GPU เดียวกัน
- **c2 → c3 (เพิ่ม GPU) เพิ่มความจุเป็น 2 เท่า (256 → ≥ 512)** และ throughput ที่ N=512 จาก 4,674 เป็น 12,511 tok/s (2.7 เท่า เพราะ c2 ที่ N=512 อิ่มตัวจนคิวยาว) · ที่ N เท่ากันตัวเลข c3 ดีกว่า c2 ชัด เช่น N=256: TTFT p95 153 vs 767 ms · speed p5 33.6 vs 21.4 tok/s
- ข้อจำกัดหลักเมื่อโหลดสูงคือ speed p5 (token/s ต่อผู้ใช้) ที่ลดลงเมื่อ batch ใหญ่ขึ้น ส่วน TTFT ยังต่ำจน N ใกล้ความจุ · c3 ที่ N=512 ยังเหลือ margin speed p5 24.1 > 15 จึงคาดว่าความจุจริงสูงกว่า 512 แต่โปรโตคอลหยุดที่ 512
- `least_conn` แบ่งคำขอระหว่าง 2 replica สม่ำเสมอ (ตัวอย่างช่วง C1: 5/5 · ช่วงอัด `gpu-load.gif`: 54/44 คำตอบสำเร็จบนหน้า `/telemetry`)

## 4 · Failover (C4 · `failover_timeline.json`)

| รายการ | ค่า |
|---|---|
| ผู้ใช้พร้อมกัน | 256 (= ⌊512 × 0.5⌋) |
| เริ่ม (t0) | 2026-12-19T17:13:23.457Z |
| หยุด replica 8002 (GPU 1) | วินาที 30 (17:13:53.460Z) · `stopped_upstreams = ["127.0.0.1:8002"]` |
| error ช่วง [0, 30) | **0** |
| error ช่วง [30, 40) | 126 (122 เป็น stream ที่ขาดกลางทางเพราะ replica ถูกปิดระหว่างส่ง SSE) |
| error ช่วง [40, 90) | **0** |
| ผล | **PASS** |
| เปิดคืน | หลังครบ 90 วินาที loadgen เรียก `start_c3.sh c3` ซึ่งเริ่ม **ทั้ง 2 replica** ใหม่ (ออกแบบไว้ใน `loadgen.py`) · c3 พร้อมอีกครั้ง 17:16:10.299Z |

- `nginx_error.log` ช่วงหยุด: `upstream prematurely closed connection while reading upstream` 134 บรรทัด (stream ที่กำลังส่งจาก 8002) · `connect() failed (111: Connection refused)` และ `upstream server temporarily disabled` อย่างละ 6 บรรทัด → NGINX ตัด 8002 ออก (`max_fails=1`) แล้วส่งคำขอใหม่ไป 8001 ทั้งหมด จึงไม่มี error หลังวินาที 40
- คำขอที่ตอบไปแล้วบางส่วนแล้ว replica หาย NGINX ลองซ้ำไม่ได้ (ส่ง header ไปแล้ว) จึงเป็น error ของช่วง [30, 40) ตามที่โจทย์คาด
- หน้า `/telemetry` (`gpu-failover.gif` = วินาที 25–45): แถว 8002 เปลี่ยนเป็น `down · ล่ม` ที่วินาที ~32 ขณะที่ 8001 ยัง `up` และตัวนับเพิ่มต่อเนื่อง

## 5 · หมายเหตุ

- `nginx_error.log` มี `no live upstreams` 686 บรรทัดเวลา 17:14:55–17:16:10 ซึ่งอยู่ **หลังจบช่วงวัด failover** (t0 + 90 s = 17:14:53): ขั้นเปิดคืนของ loadgen เริ่ม 8001 ใหม่ด้วย ระหว่างนั้นไม่มี replica ใดพร้อม คำขอที่ล้มเหลวมาจากคิวของเว็บ (Dispatcher ที่ยังส่งงานค้างจากการอัด GIF) ไม่อยู่ใน `loadgen_raw.jsonl` และไม่กระทบ `summary.json` · หน้า `/telemetry` แสดงทั้ง 2 แถวเป็น `down` ในช่วงนั้น ซึ่งอยู่นอกช่วงของ GIF
- `worker_connections exceed open file resource limit: 1024` 4 บรรทัด (16:30–16:41 ก่อนเริ่ม c1) · แก้โดยเพิ่ม `worker_rlimit_nofile 65535` ใน `start_c3.sh` และ `nginx*.conf` ก่อนวัด c2/c3 (ทั้ง 3 ไฟล์ใน `results/serving/` มีค่านี้)
- เว็บช่วง C1/อัด GIF เปิดที่พอร์ต host 3431 (container 3430) เพราะเว็บของแทร็ก A ใช้ 3430 อยู่ · คำขอของเว็บอยู่ใน `nginx_access.log` แต่ไม่อยู่ใน `loadgen_raw.jsonl`
