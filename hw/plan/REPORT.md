# REPORT · supporttriage

**run:** `supporttriage-20261218-235855` · `/workspace/.agent-team/supporttriage-20261218-235855` · โจทย์: สร้างระบบ SupportTriage (ข้อ 5 · แทร็ก B · เลขผู้สอบ 29 · ป้ายเครื่อง STUDENT_TAG=hw-29b-axq9g1 · nonce axq9g1jdl41z · SEED 4244117970) ครบตามเอกสารใน /workspace/supporttriage/ref/docs/ (DESIGN.md เป็นหลัก) : เว็บ Next.js + PostgreSQL Outbox + Dispatcher แบบสตรีม (SSE) พอร์ต 3430 พร้อมโหมดจำลอง nginx + mock-ai-0/1 (OpenAI-compatible stream + logprobs) ที่เปิดได้ด้วย cp .env.example .env && docker compose up -d --build · และชุดสคริปต์ AI ที่รันบนเครื่องเช่า 2 GPU: QLoRA Qwen/Qwen3-4B-Instruct-2507 (ช่วง train ไม่เกิน 60 นาที), vLLM (baseline = ไม่ใส่ adapter · trained = ใส่ adapter) พอร์ต 8001/8002 หลัง NGINX least_conn แบบ c1/c2/c3, วัด validation + ชุดวัดผลลับ, loadgen แบบสตรีม (ttft · speed_tps), failover, summarize และ Live Training Dashboard · กติกาและรูปแบบไฟล์ผลยึด /workspace/supporttriage/ref/README-final.md และ /workspace/supporttriage/ref/problem.md · โค้ดตัวอย่างจากแล็บอยู่ที่ /workspace/supporttriage/ref/labs/ (อ่านเป็นแนวทาง ห้ามคัดลอกค่าที่ไม่ตรงโจทย์) · ห้ามใส่ API key หรือรหัสผ่านจริงในไฟล์ใด

## ตารางบล็อก (แผน vs จริง)

| บล็อก | สกิล | บัญชีแผน | บัญชีจริง | นาทีแผน | นาทีจริง | tokens (ไม่รวม cache read) | ครั้ง | สถานะ | ไฟล์ผล |
|---|---|---|---|---|---|---|---|---|---|
| **B01** | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 5.19 | 0.60 | 22,510 | 1 | ok | ✅ docker-compose.yml |
| B02 | 🖼️ image | cyolo1(ทำ) | cyolo1(ทำ) | 5.19 | 0.75 | 20,809 | 1 | ok | ✅ web/public/logo.png |
| **B03** | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 12.98 | 0.97 | 14,420 | 1 | ok | ✅ web/db/schema.sql |
| B04 | 🔍 review | cyolo1(ทำ), yolo2(ตรวจ) | cyolo1(ทำ), yolo2(ตรวจ) | 15.58 | 4.77 | 344,718 | 6 | ok | ✅ web/lib/rules.ts |
| B05 | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 12.98 | 2.60 | 27,288 | 1 | ok | ✅ mock-ai/server.js |
| B06 | 🔍 review | cyolo1(ทำ), yolo2(ตรวจ) | cyolo1(ทำ), yolo2(ทำ), yolo1(ทำ), cyolo1(ตรวจ) | 31.16 | 2.98 | 189,472 | 4 | ok | ✅ web/dispatcher/index.ts |
| **B07** | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ), yolo1(ทำ) | 25.97 | 2.33 | 82,547 | 2 | ok | ✅ web/app/api/submit/route.ts |
| **B08** | 🧠 yolo | yolo2(ทำ) | yolo1(ทำ) | 17.31 | 8.02 | 162,103 | 1 | ok | ✅ web/app/results/page.tsx |
| B09 | 🧠 yolo | yolo2(ทำ) | yolo1(ทำ) | 17.31 | 12.37 | 202,269 | 1 | ok | ✅ ai/train/train_qlora.py |
| B10 | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 12.98 | 2.07 | 46,934 | 1 | ok | ✅ ai/serve/start_c3.sh |
| B11 | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 25.97 | 4.70 | 90,174 | 1 | ok | ✅ ai/loadgen/loadgen.py |
| B12 | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 12.98 | 3.43 | 28,252 | 1 | ok | ✅ dashboard/capture.mjs |
| **B13** | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 12.98 | 7.98 | 118,814 | 1 | ok | ✅ TEST.md |

- tokens รวมของบล็อก **1,350,310** = ผลรวมจาก ledger ของ run (22 การเรียก) **1,350,310** ✅ ตรงกัน
- การเรียกที่ไม่ใช่บล็อก (ตรวจความพร้อม ฯลฯ): 0 ครั้ง · 0 tokens (ไม่นับในตาราง)
- เวลารวม: แผน 77.0 นาที · จริง 498.3 นาที
- บล็อกเสร็จ 13/13

## ภาพ

![Gantt จริง](gantt-actual.png)

![แผน vs จริง](compare.png)

## ความต่างระหว่างแผนกับของจริง

- B06: แผน cyolo1(ทำ), yolo2(ตรวจ) → จริง cyolo1(ทำ), yolo2(ทำ), yolo1(ทำ), cyolo1(ตรวจ)
- B07: แผน cyolo1(ทำ) → จริง cyolo1(ทำ), yolo1(ทำ)
- B08: แผน yolo2(ทำ) → จริง yolo1(ทำ)
- B09: แผน yolo2(ทำ) → จริง yolo1(ทำ)
- (export ส่งเป็นฝั่ง yolo/cyolo ไม่ผูกบัญชี เพื่อให้ failover ของ agent-team ทำงาน → agent-team เลือกบัญชีในฝั่งเองตามโหลด/โควตา ดู references/run.md)
- event worker_switch: B06#w1 cyolo1→ cyolo1 ล้มเพราะ limit
- event worker_switch: B07 cyolo1→ cyolo1 ล้มเพราะ limit
- event worker_stop:  → โควตา 84% ≥ เกณฑ์ 80%
- event worker_switch: B06#r1 yolo1→yolo1 บัญชี yolo1 หยุดรับงาน: โควตา 84% ≥ เกณฑ์ 80% (บันทึกซ้ำ 1,964 ครั้งระหว่างรอโควตา · ย่อเหลือบรรทัดเดียว)

## ตัวปรับเวลา k (calib.json)

`/workspace/plans/calib.json`: {"cyolo": 0.14, "image": 0.1, "review": 0.1148, "yolo": 0.4076}

k = นาทีจริง ÷ นาทีแผน (ก่อนคูณ k) แยกตามสกิล · `plan` ครั้งถัดไปคูณเวลาแต่ละบล็อกด้วย k ของสกิลนั้น

## เหตุการณ์ระหว่างรันจริง (บันทึกโดยผู้สอบ)

เวลารวมนับจากเริ่ม run ถึงบล็อกสุดท้าย รวมช่วงที่หยุดรอโควตาและพักข้ามคืน · run นี้รันพร้อมกับ run ของแทร็ก A บนบัญชีชุดเดียวกัน

| เวลา (Asia/Bangkok) | เหตุการณ์ | สิ่งที่ทำ |
|---|---|---|
| 18 ธ.ค. 23:58 | เริ่ม run (แผนให้ cyolo1 ทำ 11 จาก 13 บล็อก เพื่อประหยัดโควตาสัปดาห์ของ yolo2) · B13 มีคำสั่งให้รอจน container ของ coolercheck ปิดก่อน เพราะใช้พอร์ต 3430 เหมือนกัน | — |
| 19 ธ.ค. 00:12 | B04 ไม่ได้ `APPROVED` ใน 2 รอบ · ผู้ตรวจยืนยันว่าตรรกะถูก (Vitest 69/69) แต่ไฟล์ `parse.ts` `access.ts` `auth.ts` `report.ts` และไฟล์ทดสอบไม่มี เพราะ prompt จำกัดให้เขียนเฉพาะ `web/lib/rules.ts` และ B01 ไม่ได้สร้าง `web/package.json` | `--set` prompt ของ B04 B06 B07 B08 เป็น "เขียนได้ทุกไฟล์ที่เกณฑ์เสร็จระบุ" และ `max_rounds=4` → B04 ผ่านรอบ 1 |
| 00:2x | cyolo1 โควตา 5 ชั่วโมงหมด (รีเซ็ต 04:48) ขณะทำ B07 และ B06 → เกิดเหตุการณ์ตรงกับ What-if ใน PLAN.md | ย้าย B07 และ B13 ไปฝั่ง yolo · B06 ให้ yolo2 ทำ yolo1 ตรวจ · `--threshold 90` · B07 ผ่านโดย yolo1 |
| 00:48 | ผู้สอบสั่งพักงาน (B06 ทำรอบแรกเสร็จ รอตรวจ · B08 กำลังรัน) | หยุด process ของ run |
| 08:01 | resume เมื่อโควตารีเซ็ต · B06 กลับมาตรวจข้ามค่าย (yolo1 ทำ · cyolo1 ตรวจ) · B13 ให้ cyolo1 | B06 `APPROVED` รอบ 1 · B08 · B13 ผ่าน (ผล smoke test อยู่ใน `app/TEST.md`) |

บทเรียน: (1) What-if "cyolo1 หมด" เกิดขึ้นจริงภายใน 30 นาทีหลังเริ่ม · การรัน 2 แผนพร้อมกันทำให้โควตาของบัญชีเดียวหมดเร็วกว่าที่แผนแต่ละแผนคาด เพราะ KC-QUEST คิดโควตาแยกแผน (2) เกณฑ์เสร็จที่ระบุหลายไฟล์ต้องไม่ขัดกับบรรทัด "เขียนเฉพาะไฟล์ผลหลัก" ใน prompt (3) บล็อก review ใช้ input token สูงมาก (ผู้ตรวจอ่านทั้งโปรเจกต์ทุกรอบ) ควรเผื่อโควตาของผู้ตรวจมากกว่าผู้ทำ

## บล็อกที่คลาดจากแผนมากที่สุด: B06 (Dispatcher)

- **ตัวเลข:** แผน 31.16 นาที ผู้ทำ cyolo1 ผู้ตรวจ yolo2 · จริง 4 ครั้ง 189,472 tokens ผู้ทำเปลี่ยน 3 บัญชี (cyolo1 → yolo2 → yolo1) และผู้ตรวจย้ายไป cyolo1 · เวลาทำงานจริงรวม 2.98 นาที แต่บล็อกนี้ค้างตั้งแต่ราว 00:2x ถึง 08:01 น. ของ 19 ธ.ค.
- **ผลต่อทั้ง run:** เวลารวมจริง 498.3 นาที เทียบแผน 77.0 นาที ส่วนต่างเกือบทั้งหมดมาจาก B06 รอโควตา เพราะ B06 อยู่บนเส้นทางวิกฤตก่อน B08 และ B13
- **สาเหตุ:** โควตา 5 ชั่วโมงของ cyolo1 หมดภายใน 30 นาทีแรก (รันพร้อมแผนของแทร็ก A บนบัญชีชุดเดียวกัน) ตรงกับ What-if ใน PLAN.md จากนั้น yolo1 ถึงเกณฑ์โควตา 80 % ระบบจึงสลับผู้ทำวนซ้ำ (บรรทัด `worker_switch` ที่ย่อไว้ด้านบน) จนผู้สอบสั่งพักงานและ resume ตอนโควตารีเซ็ต
- **บล็อกที่ใช้ tokens มากที่สุด** คือ B04 (344,718 tokens · 6 ครั้ง) เพราะ prompt จำกัดให้เขียนเฉพาะ `web/lib/rules.ts` แต่ผู้ตรวจต้องการไฟล์ประกอบ · ครั้งหน้าควรกระจายแผนของ 2 แทร็กให้ไม่ใช้บัญชีเดียวกันพร้อมกัน และใส่ไฟล์ประกอบใน output ของบล็อกตั้งแต่แผน
