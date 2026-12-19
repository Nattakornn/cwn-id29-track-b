# PLAN · supporttriage

**โจทย์:** สร้างระบบ SupportTriage (ข้อ 5 · แทร็ก B · เลขผู้สอบ 29 · ป้ายเครื่อง STUDENT_TAG=hw-29b-axq9g1 · nonce axq9g1jdl41z · SEED 4244117970) ครบตามเอกสารใน /workspace/supporttriage/ref/docs/ (DESIGN.md เป็นหลัก) : เว็บ Next.js + PostgreSQL Outbox + Dispatcher แบบสตรีม (SSE) พอร์ต 3430 พร้อมโหมดจำลอง nginx + mock-ai-0/1 (OpenAI-compatible stream + logprobs) ที่เปิดได้ด้วย cp .env.example .env && docker compose up -d --build · และชุดสคริปต์ AI ที่รันบนเครื่องเช่า 2 GPU: QLoRA Qwen/Qwen3-4B-Instruct-2507 (ช่วง train ไม่เกิน 60 นาที), vLLM (baseline = ไม่ใส่ adapter · trained = ใส่ adapter) พอร์ต 8001/8002 หลัง NGINX least_conn แบบ c1/c2/c3, วัด validation + ชุดวัดผลลับ, loadgen แบบสตรีม (ttft · speed_tps), failover, summarize และ Live Training Dashboard · กติกาและรูปแบบไฟล์ผลยึด /workspace/supporttriage/ref/README-final.md และ /workspace/supporttriage/ref/problem.md · โค้ดตัวอย่างจากแล็บอยู่ที่ /workspace/supporttriage/ref/labs/ (อ่านเป็นแนวทาง ห้ามคัดลอกค่าที่ไม่ตรงโจทย์) · ห้ามใส่ API key หรือรหัสผ่านจริงในไฟล์ใด

วางแผนเมื่อ 19/12/2026 00:45 · MAX_AGENTS 6 · บัญชี cyolo1, yolo1, yolo2 · ตัวปรับเวลา k {"yolo": 0.6925, "*": 0.6925}

> แผนนี้ยังไม่ได้รันจริง — KC-QUEST เลือกบัญชีจากโควตา แล้วจำลองเวลาตาม dependency

## 1) โควตาของแต่ละบัญชี

| บัญชี | แพลน | ใช้ไป 5 ชม. | ใช้ไปสัปดาห์ | headroom | รีเซ็ต/หมดอายุ (ชม.) | U | slot | ที่มา |
|---|---|---|---|---|---|---|---|---|
| cyolo1 | default | 100% | 0% | **0%** | 168.0 | 0.125 | 0 | สมมติ (--accounts) |
| yolo1 | default | 20% | 0% | **80%** | 168.0 | 0.125 | 3 | สมมติ (--accounts) |
| yolo2 | default | 20% | 0% | **80%** | 168.0 | 0.125 | 3 | สมมติ (--accounts) |

- ⚠ ทุกบัญชีเป็นค่าสมมติ (--accounts มี % ครบ) → ไม่ได้เรียก team.py check/quota

## 2) DAG + สกิล + บัญชี

![DAG](dag.png)

**สายวิกฤต:** B01 → B03 → B07 → B08 → B13 · ยาว 9.6M tok

## 3) ตารางแจกงาน (เหตุผล KC-QUEST ทุกบล็อก)

| บล็อก | สกิล | ชื่อ | ขนาด · c | รอ | rank | บัญชี (บทบาท) | เริ่ม–จบ (นาที) | เหตุผล KC-QUEST |
|---|---|---|---|---|---|---|---|---|
| B09 | 🧠 yolo | เตรียมข้อมูล + QLoRA Qwen3-4B + prompt.md | L · 3 | – | 7.5 | yolo1 (ทำ) | 0.0–17.3 | ทำ: yolo1 27.7 (U=0.125 F=0.01 S=0.722 S=0.781 L=0.0) · 3.00M ≈ 5ชม. 7.8% / สัปดาห์ 0.98% · อันดับ 2 yolo2 27.7 |
| **B01** | ⚙️ cyolo | โครงโปรเจกต์ docker-compose · .env.example · Next.js scaffold | S · 0.6 | – | 9.6 | ❌ | unassigned | ไม่มีบัญชีชุดไหนปิดบล็อกนี้ได้ (แบ่งให้เล็กลง / เพิ่มบัญชี / ลด n) |
| **B03** | ⚙️ cyolo | DB schema + migrate + seed | M · 1.5 | B01 | 9 | ❌ | blocked | รอบล็อกที่ไม่มีบัญชีรับ |
| B04 | 🔍 review | กติกา R1–R4 · G1–G12 · parse conf_pct · BUG_MODE · สิทธิ์ · รายงาน + unit tests | M · 1.5 | B01 | 9 | ❌ | blocked | รอบล็อกที่ไม่มีบัญชีรับ |
| **B07** | ⚙️ cyolo | API routes + SSE stream | L · 3 | B03, B04 | 7.5 | ❌ | blocked | รอบล็อกที่ไม่มีบัญชีรับ |
| B05 | ⚙️ cyolo | mock-ai (SSE + logprobs) + nginx template | M · 1.5 | B01 | 6 | ❌ | blocked | รอบล็อกที่ไม่มีบัญชีรับ |
| B10 | ⚙️ cyolo | GPU serving: vLLM + NGINX c1/c2/c3 | M · 1.5 | – | 6 | ❌ | unassigned | ไม่มีบัญชีชุดไหนปิดบล็อกนี้ได้ (แบ่งให้เล็กลง / เพิ่มบัญชี / ลด n) |
| B02 | 🖼️ image | โลโก้ SupportTriage | S · 0.6 | – | 5.1 | ❌ | unassigned | ไม่มีบัญชีชุดไหนปิดบล็อกนี้ได้ (แบ่งให้เล็กลง / เพิ่มบัญชี / ลด n) |
| B06 | 🔍 review | Outbox Dispatcher แบบสตรีม (G4 4:1 · G5 · NOTIFY · upstream_stats) | L · 3 | B03, B04, B05 | 4.5 | ❌ | blocked | รอบล็อกที่ไม่มีบัญชีรับ |
| **B08** | 🧠 yolo | หน้าเว็บทุกเส้นทาง + data-testid + build-stamp | L · 3 | B02, B07 | 4.5 | ❌ | blocked | รอบล็อกที่ไม่มีบัญชีรับ |
| B11 | ⚙️ cyolo | วัดผล: eval validation + ชุดลับ · loadgen สตรีม · failover · summarize | L · 3 | B09, B10 | 4.5 | ❌ | blocked | รอบล็อกที่ไม่มีบัญชีรับ |
| B12 | ⚙️ cyolo | Live Training Dashboard + สคริปต์จับภาพ timelapse | M · 1.5 | – | 3 | ❌ | unassigned | ไม่มีบัญชีชุดไหนปิดบล็อกนี้ได้ (แบ่งให้เล็กลง / เพิ่มบัญชี / ลด n) |
| **B13** | ⚙️ cyolo | รวมระบบ · docker compose โหมดจำลอง · smoke test | M · 1.5 | B06, B08, B11, B12 | 1.5 | ❌ | blocked | รอบล็อกที่ไม่มีบัญชีรับ |

## 4) Gantt แผน

![Gantt](gantt-plan.png)

## 5) รอบแจกงาน

| นาทีที่ | บล็อกที่เริ่ม |
|---|---|
| 0 | B09→yolo1 |

## 6) สรุป

- บล็อก 13 · แจกได้ 1 · agent พร้อมกันสูงสุด 1/6
- เวลาประมาณ 17.3 นาที (แท่ง Gantt) · ไฟล์ผลของทีม: `/workspace/plans/supporttriage-whatif/app/`
- ⚠ บล็อกที่ไม่มีบัญชีรับ: B01, B02, B10, B12, B03, B04, B05, B06, B07, B08, B11, B13 → แบ่งให้เล็กลง / เพิ่มบัญชี / ลด n

ต่อไป: `dagplan.py export supporttriage-whatif` → `dagplan.py run supporttriage-whatif` → `dagplan.py report supporttriage-whatif`
