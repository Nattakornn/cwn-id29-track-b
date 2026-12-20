# PLAN · supporttriage-ai

**โจทย์:** เติมสคริปต์ฝั่ง AI ที่ยังขาดของ SupportTriage (แทร็ก B · hw-29b-axq9g1 · nonce axq9g1jdl41z · SEED 4244117970) ในโฟลเดอร์ app เดิม ให้รันระยะ M · C บนเครื่องเช่า 2 GPU ได้ครบ

วางแผนเมื่อ 19/12/2026 21:44 · MAX_AGENTS 6 · บัญชี cyolo1, yolo1, yolo2 · ตัวปรับเวลา k {"yolo": 0.4076, "*": 0.1778, "cyolo": 0.14, "image": 0.1, "review": 0.1148}

> แผนนี้ยังไม่ได้รันจริง — KC-QUEST เลือกบัญชีจากโควตา แล้วจำลองเวลาตาม dependency

## 1) โควตาของแต่ละบัญชี

| บัญชี | แพลน | ใช้ไป 5 ชม. | ใช้ไปสัปดาห์ | headroom | รีเซ็ต/หมดอายุ (ชม.) | U | slot | ที่มา |
|---|---|---|---|---|---|---|---|---|
| cyolo1 | plus | 0% | 16% | **84%** | 139.3 | 0.147 | 3 | team.py quota |
| yolo1 | default | 0% | 9% | **91%** | 134.3 | 0.152 | 3 | team.py quota |
| yolo2 | default | 5% | 1% | **95%** | 166.3 | 0.126 | 3 | team.py quota |


## 2) DAG + สกิล + บัญชี

![DAG](dag.png)

**สายวิกฤต:** F3 · ยาว 3M tok

## 3) ตารางแจกงาน (เหตุผล KC-QUEST ทุกบล็อก)

| บล็อก | สกิล | ชื่อ | ขนาด · c | รอ | rank | บัญชี (บทบาท) | เริ่ม–จบ (นาที) | เหตุผล KC-QUEST |
|---|---|---|---|---|---|---|---|---|
| **F3** | 🧠 yolo | เติม ai/eval + failover + summarize (สตรีม) | L · 3 | – | 3 | yolo1 (ทำ) | 0.0–10.2 | ทำ: yolo1 35.1 (U=0.152 F=0.011 S=0.922 S=1.0 L=0.0) · 3.00M ≈ 5ชม. 7.8% / สัปดาห์ 0.98% · อันดับ 2 yolo2 33.3 |
| F2 | ⚙️ cyolo | เติม ai/serve: start_c1/c2 · stop_all · nginx confs · README | M · 1.5 | – | 1.5 | cyolo1 (ทำ) | 0.0–2.6 | ทำ: cyolo1 25.7 (U=0.147 F=0.006 S=0.961 S=0.35 L=0.0) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% |
| F4 | ⚙️ cyolo | เติม gpu_agent + dashboard server/หน้า + backcheck | M · 1.5 | – | 1.5 | cyolo1 (ทำ) | 0.0–2.6 | ทำ: cyolo1 21.8 (U=0.147 F=0.006 S=0.922 S=0.35 L=0.333) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% |

## 4) Gantt แผน

![Gantt](gantt-plan.png)

## 5) รอบแจกงาน

| นาทีที่ | บล็อกที่เริ่ม |
|---|---|
| 0 | F2→cyolo1, F4→cyolo1, F3→yolo1 |

## 6) สรุป

- บล็อก 3 · แจกได้ 3 · agent พร้อมกันสูงสุด 3/6
- เวลาประมาณ 10.2 นาที (แท่ง Gantt) · ไฟล์ผลของทีม: `/workspace/plans/supporttriage-ai/app/`

ต่อไป: `dagplan.py export supporttriage-ai` → `dagplan.py run supporttriage-ai` → `dagplan.py report supporttriage-ai`
