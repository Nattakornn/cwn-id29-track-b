# PLAN · supporttriage

**โจทย์:** สร้างระบบ SupportTriage (ข้อ 5 · แทร็ก B · เลขผู้สอบ 29 · ป้ายเครื่อง STUDENT_TAG=hw-29b-axq9g1 · nonce axq9g1jdl41z · SEED 4244117970) ครบตามเอกสารใน /workspace/supporttriage/ref/docs/ (DESIGN.md เป็นหลัก) : เว็บ Next.js + PostgreSQL Outbox + Dispatcher แบบสตรีม (SSE) พอร์ต 3430 พร้อมโหมดจำลอง nginx + mock-ai-0/1 (OpenAI-compatible stream + logprobs) ที่เปิดได้ด้วย cp .env.example .env && docker compose up -d --build · และชุดสคริปต์ AI ที่รันบนเครื่องเช่า 2 GPU: QLoRA Qwen/Qwen3-4B-Instruct-2507 (ช่วง train ไม่เกิน 60 นาที), vLLM (baseline = ไม่ใส่ adapter · trained = ใส่ adapter) พอร์ต 8001/8002 หลัง NGINX least_conn แบบ c1/c2/c3, วัด validation + ชุดวัดผลลับ, loadgen แบบสตรีม (ttft · speed_tps), failover, summarize และ Live Training Dashboard · กติกาและรูปแบบไฟล์ผลยึด /workspace/supporttriage/ref/README-final.md และ /workspace/supporttriage/ref/problem.md · โค้ดตัวอย่างจากแล็บอยู่ที่ /workspace/supporttriage/ref/labs/ (อ่านเป็นแนวทาง ห้ามคัดลอกค่าที่ไม่ตรงโจทย์) · ห้ามใส่ API key หรือรหัสผ่านจริงในไฟล์ใด

วางแผนเมื่อ 18/12/2026 23:58 · MAX_AGENTS 6 · บัญชี cyolo1, yolo1, yolo2 · ตัวปรับเวลา k {"yolo": 0.6925, "*": 0.6925}

> แผนนี้ยังไม่ได้รันจริง — KC-QUEST เลือกบัญชีจากโควตา แล้วจำลองเวลาตาม dependency

## 1) โควตาของแต่ละบัญชี

| บัญชี | แพลน | ใช้ไป 5 ชม. | ใช้ไปสัปดาห์ | headroom | รีเซ็ต/หมดอายุ (ชม.) | U | slot | ที่มา |
|---|---|---|---|---|---|---|---|---|
| cyolo1 | plus | 0% | 0% | **100%** | 161.0 | 0.13 | 3 | team.py quota |
| yolo1 | default | 16% | 2% | **84%** | 156.0 | 0.133 | 3 | team.py quota |
| yolo2 | default | 19% | 72% | **28%** | 20.0 | 0.545 | 3 | team.py quota |


## 2) DAG + สกิล + บัญชี

![DAG](dag.png)

**สายวิกฤต:** B01 → B03 → B07 → B08 → B13 · ยาว 9.6M tok

## 3) ตารางแจกงาน (เหตุผล KC-QUEST ทุกบล็อก)

| บล็อก | สกิล | ชื่อ | ขนาด · c | รอ | rank | บัญชี (บทบาท) | เริ่ม–จบ (นาที) | เหตุผล KC-QUEST |
|---|---|---|---|---|---|---|---|---|
| **B01** | ⚙️ cyolo | โครงโปรเจกต์ docker-compose · .env.example · Next.js scaffold | S · 0.6 | – | 9.6 | cyolo1 (ทำ) | 0.0–5.2 | ทำ: cyolo1 30.5 (U=0.13 F=0.002 S=0.984 S=0.7 L=0.0) · 0.60M ≈ 5ชม. 1.56% / สัปดาห์ 0.2% |
| B09 | 🧠 yolo | เตรียมข้อมูล + QLoRA Qwen3-4B + prompt.md | L · 3 | – | 7.5 | yolo2 (ทำ) | 0.0–17.3 | ทำ: yolo2 45.2 (U=0.545 F=0.035 S=0.732 S=0.781 L=0.0) · 3.00M ≈ 5ชม. 7.8% / สัปดาห์ 0.98% · อันดับ 2 yolo1 28.7 |
| B10 | ⚙️ cyolo | GPU serving: vLLM + NGINX c1/c2/c3 | M · 1.5 | – | 6 | cyolo1 (ทำ) | 0.0–13.0 | ทำ: cyolo1 22.7 (U=0.13 F=0.005 S=0.945 S=0.438 L=0.333) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% |
| B02 | 🖼️ image | โลโก้ SupportTriage | S · 0.6 | – | 5.1 | cyolo1 (ทำ) | 0.0–5.2 | ทำ: cyolo1 18.1 (U=0.13 F=0.002 S=0.93 S=0.372 L=0.667) · 0.60M ≈ 5ชม. 1.56% / สัปดาห์ 0.2% |
| **B03** | ⚙️ cyolo | DB schema + migrate + seed | M · 1.5 | B01 | 9 | cyolo1 (ทำ) | 5.2–18.2 | ทำ: cyolo1 25.2 (U=0.13 F=0.005 S=0.891 S=0.657 L=0.333) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% |
| B04 | 🔍 review | กติกา R1–R4 · G1–G12 · parse conf_pct · BUG_MODE · สิทธิ์ · รายงาน + unit tests | M · 1.5 | B01 | 9 | cyolo1 (ทำ), yolo2 (ตรวจ) | 5.2–20.8 | ทำ: cyolo1 21.3 (U=0.13 F=0.005 S=0.852 S=0.657 L=0.667) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% <br> ตรวจ: yolo2 43.4 (U=0.545 F=0.005 S=0.72 S=0.938 L=0.333) · 0.45M ≈ 5ชม. 1.17% / สัปดาห์ 0.15% · อันดับ 2 yolo1 31.8 |
| B05 | ⚙️ cyolo | mock-ai (SSE + logprobs) + nginx template | M · 1.5 | B01 | 6 | cyolo1 (ทำ) | 13.0–26.0 | ทำ: cyolo1 17.4 (U=0.13 F=0.005 S=0.813 S=0.438 L=0.667) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% |
| B11 | ⚙️ cyolo | วัดผล: eval validation + ชุดลับ · loadgen สตรีม · failover · summarize | L · 3 | B09, B10 | 4.5 | cyolo1 (ทำ) | 18.2–44.1 | ทำ: cyolo1 14.7 (U=0.13 F=0.01 S=0.735 S=0.328 L=0.667) · 3.00M ≈ 5ชม. 7.8% / สัปดาห์ 0.98% |
| **B07** | ⚙️ cyolo | API routes + SSE stream | L · 3 | B03, B04 | 7.5 | cyolo1 (ทำ) | 20.8–46.7 | ทำ: cyolo1 16.8 (U=0.13 F=0.01 S=0.657 S=0.547 L=0.667) · 3.00M ≈ 5ชม. 7.8% / สัปดาห์ 0.98% |
| B06 | 🔍 review | Outbox Dispatcher แบบสตรีม (G4 4:1 · G5 · NOTIFY · upstream_stats) | L · 3 | B03, B04, B05 | 4.5 | cyolo1 (ทำ), yolo2 (ตรวจ) | 26.0–57.1 | ทำ: cyolo1 12.3 (U=0.13 F=0.01 S=0.579 S=0.328 L=0.667) · 3.00M ≈ 5ชม. 7.8% / สัปดาห์ 0.98% <br> ตรวจ: yolo2 39.5 (U=0.545 F=0.011 S=0.697 S=0.469 L=0.0) · 0.90M ≈ 5ชม. 2.34% / สัปดาห์ 0.29% · อันดับ 2 yolo1 24.7 |
| B12 | ⚙️ cyolo | Live Training Dashboard + สคริปต์จับภาพ timelapse | M · 1.5 | – | 3 | cyolo1 (ทำ) | 44.1–57.1 | ทำ: cyolo1 10.0 (U=0.13 F=0.005 S=0.54 S=0.218 L=0.667) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% |
| **B08** | 🧠 yolo | หน้าเว็บทุกเส้นทาง + data-testid + build-stamp | L · 3 | B02, B07 | 4.5 | yolo2 (ทำ) | 46.7–64.1 | ทำ: yolo2 35.5 (U=0.545 F=0.037 S=0.619 S=0.469 L=0.333) · 3.00M ≈ 5ชม. 7.8% / สัปดาห์ 0.98% · อันดับ 2 yolo1 24.0 |
| **B13** | ⚙️ cyolo | รวมระบบ · docker compose โหมดจำลอง · smoke test | M · 1.5 | B06, B08, B11, B12 | 1.5 | cyolo1 (ทำ) | 64.1–77.0 | ทำ: cyolo1 14.4 (U=0.13 F=0.005 S=0.501 S=0.109 L=0.0) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% |

## 4) Gantt แผน

![Gantt](gantt-plan.png)

## 5) รอบแจกงาน

| นาทีที่ | บล็อกที่เริ่ม |
|---|---|
| 0 | B01→cyolo1, B10→cyolo1, B02→cyolo1, B09→yolo2 |
| 5.2 | B03→cyolo1, B04→cyolo1+yolo2 |
| 13 | B05→cyolo1 |
| 18.2 | B11→cyolo1 |
| 20.8 | B07→cyolo1 |
| 26 | B06→cyolo1+yolo2 |
| 44.1 | B12→cyolo1 |
| 46.7 | B08→yolo2 |
| 64.1 | B13→cyolo1 |

## 6) สรุป

- บล็อก 13 · แจกได้ 13 · agent พร้อมกันสูงสุด 5/6
- เวลาประมาณ 77.0 นาที (แท่ง Gantt) · ไฟล์ผลของทีม: `/workspace/plans/supporttriage/app/`

ต่อไป: `dagplan.py export supporttriage` → `dagplan.py run supporttriage` → `dagplan.py report supporttriage`

## 7) บล็อกที่เสี่ยงที่สุด และ What-if

### บล็อกที่เสี่ยงที่สุด: B06 · Outbox Dispatcher แบบสตรีม

| เหตุผล | รายละเอียด |
|---|---|
| รอ 3 บล็อก | ต้องรอ B03 (schema) · B04 (กติกา + `parse.ts`) · B05 (mock-ai แบบ SSE) และ B13 ต้องรอ B06 |
| งานยากที่สุดของระบบ | 8 worker อ่านสตรีม SSE · เขียน `reply_draft` ทีละ chunk + `NOTIFY` · คิด `ttft_ms` · ถอด `conf_pct` จาก logprobs · G4 ลำดับ 4 : 1 ใน transaction เดียว · G5 ลองซ้ำด้วย `X-Attempt` |
| เป็นบล็อก `review` ขนาด L | ผู้ตรวจอีกฝั่งอาจไม่อนุมัติภายใน `max_rounds=2` |
| ผลกระทบต่อการตรวจ | V9 · V10 · V15 · V16 และ TC-SSE-1 ขึ้นกับบล็อกนี้ |

แผนรับมือ: ให้ B06 มี `web/tests/dispatcher.test.ts` ของกรณี V9 · ถ้าไม่ผ่าน review ให้รันต่อด้วย `--resume` และเพิ่ม `max_rounds`

### What-if: บัญชี cyolo1 โควตาหมด (สมมติ headroom 0%)

แผนสมมติอยู่ที่ [whatif/PLAN.md](whatif/PLAN.md) และ [whatif/gantt-plan.png](whatif/gantt-plan.png) (`--accounts yolo1:80,yolo2:80,cyolo1:0`)

| | แผนจริง | What-if cyolo1 = 0% |
|---|---|---|
| เวลารวมโดยประมาณ | ≈ 77.0 นาที | แผนจบไม่ได้ (เหลือทำได้เฉพาะ B09 ≈ 17.3 นาที) |
| บล็อกที่ทำไม่ได้ | – | 12 บล็อก: บล็อก `cyolo` 8 บล็อก + B02 (`image`) ไม่มีผู้ทำ · B04 · B06 · B08 ถูกบล็อกตามสายพึ่งพา |

สรุป: แผนนี้ตั้งใจให้ cyolo1 ทำงานมาก (11 จาก 13 บล็อก) เพื่อประหยัดโควตาสัปดาห์ของ yolo2 · ราคาที่จ่ายคือ cyolo1 เป็นจุดล้มจุดเดียว (single point of failure) · ทางแก้ถ้าเกิดจริง: รันต่อด้วย `--resume` พร้อม `--set <บล็อก>.account=yolo` และให้ผู้ตรวจของบล็อก `review` เป็นอีกบัญชีฝั่ง Claude (`--set B06.worker=yolo2 --set B06.reviewer=yolo1`) · ผลที่เกิดจริงบันทึกใน `REPORT.md`
