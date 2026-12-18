# คำตอบของ AI · ระยะ A (A1–A4)

**วันที่:** 2026-12-18 · **ผู้ตอบ:** Claude Code (Claude Opus 5.5)

| ขั้น | ไฟล์ | สรุป |
|---|---|---|
| A1 | `docs/USER-STORIES.md` | 19 เรื่อง (Must 14 · Should 4 · Could 1) ทุกเรื่องเป็นบทบาทผู้ส่งงาน ผู้ตรวจทาน หรือผู้ดูแลระบบ และอ้างบรรทัดของบทสัมภาษณ์ |
| A2 | `docs/REQUIREMENTS.md` | FR 18 ข้อ · BR 16 ข้อ (G1–G12 · R1–R4) พร้อมค่าขอบ 3 จุดตรงตารางโจทย์ · NFR 8 ข้อ (p95 TTFT ≤ 2,000 ms · p5 speed ≥ 15.0 tok/s · error < 1% · `macro_f1_category` ≥ 0.850 · ดีกว่า Baseline ≥ 0.050) · ตาราง User Story → Requirement |
| A3 | `docs/DESIGN.md` | Mermaid 4 ภาพ (ตรวจแล้วว่าวาดได้) · API contract `POST /v1/chat/completions` แบบสตรีมพร้อม logprobs · การคิด `conf_pct` · system prompt · G3 · G4 · G5 · G6 · SSE ของคำตอบร่าง · ข้อกำหนดของเว็บเพื่อการตรวจครบ 5 ส่วน |
| A4 | `docs/TEST-DATA.md` · `docs/BUGS-SECRET.md` | ข้อมูลค่าขอบทุกจุดของ R1–R4 และ G1–G12 · บั๊ก 3 ข้อที่ค่าขอบ: R1 (75) · R3 (20) · G3 (ชุดด่วน 5) |

การตัดสินใจหลักในการออกแบบ:
- `conf_pct` คิดที่เว็บจาก token ที่ช่วงตัวอักษรซ้อนกับค่าของ `category` ใน `raw.text` · mock ส่ง `logprob` = ln((`conf_pct` + 0.5) ÷ 100) จึงได้ค่าเดิมพอดี
- คำตอบร่างส่งจาก Dispatcher ถึงเบราว์เซอร์ด้วย `UPDATE` + `NOTIFY` ของ PostgreSQL แล้ว SSE ที่ `/api/items/<id>/stream`
- JSON แปลงไม่ได้ หรือสตรีมขาด นับเป็นครั้งที่ไม่สำเร็จตาม G5
- NGINX `proxy_buffering off` และไม่ใช้ guided decoding เพื่อให้ Baseline และโมเดลที่เทรนใช้เงื่อนไขเดียวกัน และ R4 (หมวดนอกรายการ) ยังเกิดได้จริง
