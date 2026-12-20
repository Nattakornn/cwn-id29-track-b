# DELIVERY · SupportTriage · ข้อ 5 · แทร็ก B · `hw-29b-axq9g1`

ขั้น E3 · ณัฏฐกร มีชัย · เลขผู้สอบ 29 · 20 ธันวาคม 2026

## 1. สรุปผู้บริหาร

**ส่งมอบได้** ผ่านเกณฑ์ออกของ [TEST-PLAN.md](test/TEST-PLAN.md) หัวข้อ 7.3 ครบ 10/10 ข้อหลังแก้แผน ผ่านเกณฑ์คุณภาพโมเดลบน validation และ SLO ของโจทย์

- **เว็บ (โหมดจำลอง):** Playwright 67 Test Case รอบ D07 ผ่าน 66 · ไม่ผ่าน 1 ข้อ (TC-R4-5 · แผนผิด ไม่ใช่บั๊กเว็บ) แก้ผลที่คาดตามเอกสารออกแบบแล้วรันซ้ำผ่าน 2 รอบติดกัน และ regression ทั้งชุด **ผ่าน 67/67** ([TEST-REPORT.md หัวข้อ 7](test/TEST-REPORT.md)) · ทุก User Story ระดับ Must (14 เรื่อง) มี Test Case และผ่านทั้งหมด
- **BUG-HUNT:** เปิด `BUG_MODE=1` แล้วชุดทดสอบจับบั๊กได้ **3/3** (R1 · R3 · G3) ([BUG-HUNT.md](test/BUG-HUNT.md))
- **โมเดล:** Qwen3-4B-Instruct-2507 + LoRA ได้ `macro_f1_category` บน validation **0.999** (Baseline ไม่ใส่ adapter 0.922 · ส่วนต่าง +0.077) ผ่านทั้งค่าเป้าหมาย ≥ 0.850 และส่วนต่าง ≥ 0.050 ([COMPARE.md](results/train/COMPARE.md))
- **Serving บน 2 × RTX 4090 (vLLM):** SLO TTFT p95 ≤ 2,000 ms · speed p5 ≥ 15.0 token/s · error < 1 % · ความจุ c1 = **2** · c2 = **256** · c3 = **512** (ผ่านทุกขั้นถึงเพดานโปรโตคอล) · Failover ที่ 256 ผู้ใช้ **PASS** ([SERVING.md](results/serving/SERVING.md))
- **ค่าใช้จ่าย:** $1.166 ([cost.md](results/cost.md))

## 2. User Story → Requirement → Test Case → ผล (Must ทั้งหมด)

ที่มา: User Story และ Requirement จาก [REQUIREMENTS.md](docs/REQUIREMENTS.md) หัวข้อ US → FR/BR · Test Case จากตาราง Traceability ของ [TEST-PLAN.md](test/TEST-PLAN.md) หัวข้อ 5 · ผลจาก [regression หลังแก้](test/evidence/retest/results-regression.json) (67/67) · ผลรอบแรกอยู่ใน [results-full-bugmode0.json](test/evidence/run/results-full-bugmode0.json) (66/67)

| User Story (Must) | Requirement | Test Case | ผล |
|---|---|---|---|
| US-01 เข้าสู่ระบบ | FR-01 · BR-G12 | TC-AUTH-1 · TC-AUTH-2 · TC-G12-1 · TC-G12-2 · TC-G12-3 · TC-G12-4 · TC-G8-4 | ผ่าน 7/7 |
| US-02 วางข้อความเป็นชุด | FR-02 · FR-03 · BR-G1 | TC-G1-1 · TC-RES-1 · TC-SSE-1 · TC-G1-2 · TC-G1-3 · TC-G2-1 · TC-G2-2 · TC-G2-3 · TC-G2-4 · TC-G2-5 · TC-G3-2 · TC-G6-1 · TC-G6-2 · TC-G6-3 | ผ่าน 14/14 |
| US-03 ความยาวและบรรทัดว่าง | FR-03 · BR-G2 | TC-G1-2 · TC-G1-3 · TC-G2-1 · TC-G2-2 · TC-G2-3 · TC-G2-4 · TC-G2-5 · TC-G3-2 · TC-G6-1 · TC-G6-2 · TC-G6-3 · TC-R4-5 | ผ่าน 12/12 (TC-R4-5 ไม่ผ่านในรอบ D07 เพราะแผนผิด · ผ่านหลังแก้แผน) |
| US-04 ชุดด่วน | FR-04 · BR-G3 | TC-G3-1 · TC-G3-2 · TC-G6-4 | ผ่าน 3/3 |
| US-05 ลำดับ 4 : 1 | FR-05 · BR-G4 | TC-DISP-1 · TC-G4-1 · TC-G4-2 · TC-LB-1 · TC-FO-1 · TC-API-1 | ผ่าน 6/6 |
| US-06 หมวด เจตนา ความมั่นใจ | FR-05 · FR-06 · FR-09 · FR-14 · NFR-02 · NFR-03 | TC-DISP-1 · TC-G4-1 · TC-G4-2 · TC-LB-1 · TC-FO-1 · TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-R1-4 · TC-R1-5 · TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R3-1 · TC-R3-2 · TC-R3-3 · TC-R4-4 · TC-MOCK-1 · TC-RES-1 · TC-RES-2 · TC-G12-1 · TC-SSE-1 · TC-G5-1 · TC-G2-3 | ผ่าน 24/24 · NFR-02 · NFR-03 วัดบน GPU ในระยะ C (ดูหัวข้อ 3) |
| US-07 สตรีมคำตอบร่าง | FR-07 · FR-14 · NFR-05 | TC-SSE-1 · TC-MOCK-1 · TC-G5-1 · TC-G2-3 · TC-R1-1 · TC-G1-1 | ผ่าน 6/6 |
| US-08 เรื่องเงิน | FR-06 · BR-R1 | TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-R1-4 · TC-R1-5 · TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R3-1 · TC-R3-2 · TC-R3-3 · TC-R4-4 · TC-MOCK-1 · TC-PRI-1 | ผ่าน 14/14 |
| US-09 หมวดอื่นไม่มั่นใจ | FR-06 · BR-R2 | TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-R1-4 · TC-R1-5 · TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R3-1 · TC-R3-2 · TC-R3-3 · TC-R4-4 · TC-MOCK-1 · TC-PRI-3 | ผ่าน 14/14 |
| US-10 คำตอบร่างสั้น | FR-06 · BR-R3 · BR-G7 | TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-R1-4 · TC-R1-5 · TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R3-1 · TC-R3-2 · TC-R3-3 · TC-R4-4 · TC-MOCK-1 · TC-PRI-1 · TC-PRI-3 · TC-PRI-2 · TC-R4-1 | ผ่าน 17/17 |
| US-11 ข้อความใช้ไม่ได้ | FR-06 · BR-R4 · BR-G7 | TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-R1-4 · TC-R1-5 · TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R3-1 · TC-R3-2 · TC-R3-3 · TC-R4-4 · TC-MOCK-1 · TC-R4-1 · TC-R4-2 · TC-R4-3 · TC-R4-5 · TC-PRI-2 · TC-PRI-1 · TC-PRI-3 | ผ่าน 20/20 (TC-R4-5 ไม่ผ่านในรอบ D07 เพราะแผนผิด · ผ่านหลังแก้แผน) |
| US-12 ลองซ้ำ 3 ครั้ง | FR-08 · BR-G5 | TC-G5-1 · TC-G5-2 · TC-FO-1 | ผ่าน 3/3 |
| US-13 คิวเต็ม 429 | FR-03 · BR-G6 | TC-G1-2 · TC-G1-3 · TC-G2-1 · TC-G2-2 · TC-G2-3 · TC-G2-4 · TC-G2-5 · TC-G3-2 · TC-G6-1 · TC-G6-2 · TC-G6-3 · TC-G6-4 · TC-TEL-1 | ผ่าน 13/13 |
| US-14 แก้ป้าย | FR-10 · BR-G8 · NFR-08 | TC-G8-1 · TC-G8-2 · TC-G8-3 · TC-G8-4 · TC-G8-5 · TC-G9-3 · TC-G12-2 · TC-DISP-1 · TC-G5-2 | ผ่าน 9/9 |

ข้อที่ไม่ผ่านในรอบ D07 และการแก้:

| Test Case | สาเหตุ | แก้ | ผลรันซ้ำ |
|---|---|---|---|
| TC-R4-5 (แผนผิด · ต่ำ) | แผนคาดว่า `result-message` แสดง `help` (ตัดช่องว่าง) แต่ DESIGN.md กำหนดให้เก็บข้อความเต็มและนับ L หลังตัดช่องว่างเท่านั้น เว็บทำตามเอกสาร (`INVALID` · `msg_len` = 4) | แก้ผลที่คาดใน TEST-PLAN (RT-01) เป็นข้อความตามที่ส่ง และเพิ่มตรวจ `msg_len` = 4 · ไม่ได้แก้เว็บ | ผ่าน 2/2 · [GIF](evidence/gif/TC-R4-5-retest.gif) |

## 3. ผล Serving และคุณภาพบน GPU

| แบบ | ค่าที่ใช้ | ความจุ (ผ่าน SLO) | TTFT p95 ที่ความจุ | speed p5 ที่ความจุ | ขั้นแรกที่ไม่ผ่าน |
|---|---|---:|---:|---:|---|
| c1 | 1 replica · GPU 0 · `--max-num-seqs 1` | 2 | 1,082 ms | 91.0 tok/s | N = 4 · TTFT p95 3,009 ms |
| c2 | 1 replica · GPU 0 · Continuous Batching | 256 | 767 ms | 21.4 tok/s | N = 512 · speed p5 17.8 แต่ TTFT p95 4,759 ms |
| c3 | 2 replica × 2 GPU หลัง NGINX `least_conn` | 512 | 841 ms | 24.1 tok/s | – (ผ่านถึง N = 512 ขั้นสุดท้ายของโปรโตคอล) |

- ตัวเลขจาก [summary.json](results/serving/summary.json) ซึ่งคำนวณจาก `loadgen_raw.jsonl` · error rate = 0 % ทุกขั้นของทั้ง 3 แบบ
- **Failover** (N = 256 · หยุด replica 8002 ที่วินาที 30): error ช่วง [0, 30) · [30, 40) · [40, 90) = 0 · 126 · 0 → **PASS** (โจทย์: ผ่านเมื่อ error ช่วง [40, 90) = 0) · 122 ใน 126 เป็นสตรีมที่ขาดกลางทางขณะ replica ถูกปิด ซึ่ง NGINX ลองซ้ำไม่ได้ ([failover_timeline.json](results/serving/failover_timeline.json))
- **E2E โหมด GPU:** ส่ง 10 ข้อความแรกของ ORDER ผ่านเว็บ ได้สถานะครบใน 5.7 วินาที มี upstream ทั้ง GPU 0 และ GPU 1 ([E2E.md](results/deploy/E2E.md) · [gpu-e2e.gif](evidence/gif/gpu-e2e.gif))
- **คุณภาพ (NFR-02 · NFR-03):** validation 800 ข้อความ trained 0.999 · baseline 0.922 · ผลบนชุดวัดผลลับ 200 ข้อความผู้ตรวจคำนวณจาก [predictions.jsonl](results/quality/predictions.jsonl) และ [baseline_predictions.jsonl](results/quality/baseline_predictions.jsonl)

## 4. สิ่งที่ยังไม่ผ่านหรือมีข้อจำกัด

| เรื่อง | สถานะ | เหตุผล / สิ่งที่ควรทำต่อ |
|---|---|---|
| ความจุ c1 = 2 | ⚠️ ต่ำโดยตั้งใจ | `--max-num-seqs 1` ตอบทีละคำขอ คำขอที่ 3–4 จึงรอคิวจน TTFT เกิน 2 วินาที แบบนี้ใช้เป็นจุดเทียบเท่านั้น |
| ความจุจริงของ c3 | ⚠️ ยังไม่รู้ค่าสูงสุด | ผ่านถึง N = 512 ซึ่งเป็นขั้นสุดท้ายของโปรโตคอล speed p5 ยังเหลือ 24.1 > 15 จึงคาดว่ารับได้มากกว่านี้ |
| error 126 รายการช่วง [30, 40) ของ Failover | ตามที่โจทย์คาด | สตรีมที่ส่ง header แล้ว NGINX ลองซ้ำไม่ได้ · ฝั่งเว็บลองซ้ำตาม G5 · ถ้าต้องการลดควรหยุด replica แบบ drain ก่อนปิด |
| การแก้ระหว่างระยะ C | บันทึกแล้ว | เว็บเพิ่มการสร้างบัญชีจาก `SEED_PASSWORD` ในโหมด GPU (commit `65eb502`) และ NGINX ตั้ง `worker_rlimit_nofile 65535` เพราะ fd 1,024 ไม่พอที่ N = 512 · ทั้งสองข้อแก้ก่อนวัดผลที่รายงาน |
| คอขวดของ Serving | บันทึกแล้ว | ขั้นที่ไม่ผ่าน SLO ทุกขั้นไม่ผ่านเพราะ **TTFT p95** ไม่ใช่ speed p5: c1 ที่ N = 4 ได้ TTFT p95 3,009 ms (speed p5 91.0) และ c2 ที่ N = 512 ได้ 4,759 ms (speed p5 17.8 ยังผ่าน 15) · ประโยคใน SERVING.md ที่ว่าข้อจำกัดหลักคือ speed p5 หมายถึงแนวโน้มเมื่อ batch ใหญ่ขึ้น ไม่ใช่สาเหตุที่ขั้นเหล่านั้นไม่ผ่าน (SERVING.md อยู่ใน `results/` จึงแก้ไม่ได้) |
| `nginx_access.log` มี `$upstream_addr` = `vllm_pool` 686 บรรทัด | อธิบายไว้ | ทุกบรรทัดเป็น HTTP 502 ช่วง 17:14:55–17:15:41Z หลังจบหน้าต่าง Failover 90 วินาที (17:13:23–17:14:53Z) ตอนที่ `start_c3.sh c3` เริ่ม vLLM ใหม่ทั้ง 2 replica พร้อมกัน NGINX ไม่มี upstream ที่ใช้ได้จึงเขียนชื่อกลุ่ม `vllm_pool` แทนที่อยู่ คำขอเหล่านี้ไม่ได้มาจาก loadgen (ไม่อยู่ใน `loadgen_raw.jsonl` หรือไฟล์ predictions) น่าจะเป็นคำขอของเว็บโหมด GPU ที่ยังต่ออยู่หลังอัด GIF · ไม่มี host ภายนอก |
| เรื่องที่ยังไม่ได้ทดสอบใน E2E | ระบุใน TEST-REPORT หัวข้อ 5 | ควรเพิ่ม unit test ส่วนที่ควบคุมเวลาได้ |

## 5. ข้อสรุปตามเกณฑ์ออก

| เกณฑ์ (TEST-PLAN หัวข้อ 7.3 และโจทย์) | เป้า | ผล | สถานะ |
|---|---|---|---|
| E1 ข้อขั้นต่ำ 18 ข้อ | 100 % | 18/18 | ✅ |
| E2 กลุ่ม 1 | 20/20 | 20/20 หลังแก้แผน (19/20 รอบแรก) | ✅ |
| E3 ทุกข้อที่รัน | ≥ 64/67 | 67/67 | ✅ |
| E4 รันครบ · ถูกบล็อก 0 | 67/67 | 67/67 | ✅ |
| E5 บั๊กสูงที่เป็นเว็บผิดและค้าง | 0 | 0 | ✅ |
| E6 ข้อไม่ผ่านจัดสาเหตุ | 100 % | 1/1 | ✅ |
| E7 GIF ตามเพดาน | 67/67 | 67/67 + GIF รันซ้ำ 1 ไฟล์ | ✅ |
| E8 flaky | ≤ 2 | 0 | ✅ |
| E9 Traceability | FR 18/18 · BR 16/16 | 18/18 · 16/16 | ✅ |
| E10 เวลาตอบสนอง (โหมดจำลอง) | ≤ 60 s · ≥ 3 ครั้ง | ผ่าน (TEST-REPORT หัวข้อ 4) | ✅ |
| BUG-HUNT | ≥ 3 กติกา | 3/3 | ✅ |
| SLO Serving | มีความจุ ≥ 1 ขั้นทุกแบบ | 2 · 256 · 512 | ✅ |
| Failover | error ช่วง [40, 90) = 0 | 0 | ✅ |
| คุณภาพ ≥ 0.850 (validation) | ≥ 0.850 | 0.999 | ✅ |
| คุณภาพ − Baseline ≥ 0.050 (validation) | ≥ 0.050 | +0.077 | ✅ |

**ข้อสรุป: ส่งมอบได้** ทุกเกณฑ์ผ่าน ข้อจำกัดในหัวข้อ 4 ไม่ทำให้เกณฑ์ใดไม่ผ่าน

## 6. การแก้หลังส่งครั้งแรก (20 ธ.ค. 2026)

| เรื่อง | สิ่งที่ทำ | เหตุผล |
|---|---|---|
| `results/serving/vllm_8001.log` · `vllm_8002.log` | เอาออกจาก repository | สำเนาที่คัดลอกกลับตรงกับ heartbeat ช่วง `failover` (17:16:10Z และ 17:16:15Z) แต่ vLLM เขียนบรรทัดปิดต่อท้ายในช่วง `teardown` heartbeat บรรทัดสุดท้ายจึงเป็นฉบับที่ยาวกว่าซึ่งไม่ได้คัดลอกกลับ ไฟล์เหล่านี้ไม่อยู่ในรายการไฟล์ที่โจทย์กำหนด |
| build-stamp | `app/web/lib/git-commit.ts` อ่าน commit จากโฟลเดอร์ `.git` ที่ `docker-compose.yml` mount แบบอ่านอย่างเดียว | เปิดด้วย 3 คำสั่งตาม README แล้วได้ commit จริงแทน `nogit` · regression รอบ 2 ผ่าน (TEST-REPORT หัวข้อ 7) |
| `plan/REPORT.md` · `test/PLAN-REVIEW.md` · `docs/TEST-DATA.md` | เพิ่มหัวข้อบล็อกที่คลาดจากแผนมากที่สุด · ย่อบรรทัด `worker_switch` ที่ซ้ำ 1,964 บรรทัด · ลิงก์ ledger ของ run ระยะ D · แก้การอ้างสคริปต์ fixture ที่ไม่ได้ใช้ | ให้ครบตามเกณฑ์ B3a และ D3 และตรงกับไฟล์จริง |

## 7. หลักฐานและการส่ง

- adapter: Release `hw-final` ของ repository นี้ (`adapter.tar.gz`) · sha256 ตรงกับ [model-card.json](results/train/model-card.json)
- branch `evidence-live`: `heartbeat.jsonl` · timelapse · `vast_instance_start.json` · `vast_instance_end.json` · `instances_empty.txt` · `vast_billing.csv` · `vast_backcheck.mp4`
- `submission.json` ช่อง `hw_final_commit` ชี้ commit เนื้อหาสุดท้าย · tag `hw-final` อยู่ที่ commit ถัดไปซึ่งแก้เฉพาะช่องนั้น
- การทำงานของทีม AI: [plan/](plan/) (ระยะ B · AI · D) · [agent-team/](agent-team/) · prompt ทั้งหมดใน [PROMPTS.md](PROMPTS.md)
