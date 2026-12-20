# TEST-REPORT · SupportTriage (ข้อ 5 · แทร็ก B · ระยะ D · โหมดจำลอง)

**เลขผู้สอบ:** 29 · **ป้ายเครื่อง:** `hw-29b-axq9g1` · **เว็บ:** `http://127.0.0.1:3431` · `AI_MODE=mock` · `BUG_MODE=0` · `MOCK_DELAY_MS=200`
**รอบที่รายงาน:** รันทั้งชุดครั้งเดียว 2026-12-20 **01:32:22–01:41:18 UTC** (08:32–08:41 น. เวลาไทย) · 536 s · Playwright 1.66.1 · Chromium · `workers: 1` · `retries: 0` · คำสั่ง `cd test/e2e && npx playwright test`
**ที่มาของผล:** [evidence/run/results.json](evidence/run/results.json) (ตอนเขียนรายงานนี้ ไฟล์นี้เหมือนกับสำเนา [results-full-bugmode0.json](evidence/run/results-full-bugmode0.json) ทุกไบต์ ตรวจด้วย `cmp` · ถ้า D08 รัน `BUG_MODE=1` แล้วไฟล์ `results.json` ถูกเขียนทับ ตารางนี้จะตรงกับสำเนา `results-full-bugmode0.json`) · ล็อก [run-full.log](evidence/run/run-full.log) · ค่าจริงรายข้อ [notes-group1.md](evidence/run/notes-group1.md) · [notes-group2.md](evidence/run/notes-group2.md) · coverage [coverage.txt](evidence/run/coverage.txt)
**หลักฐาน:** GIF 67 ไฟล์ใน [`evidence/gif/`](../evidence/gif/) · ผลตรวจ ffprobe [gif-check.txt](evidence/run/gif-check.txt) · ค่าที่ใช้แปลงรายไฟล์ [gif-plan.json](evidence/run/gif-plan.json) · สคริปต์ [e2e/scripts/make-gifs.py](e2e/scripts/make-gifs.py)

## 1. สรุป

| รายการ | ผล |
|---|---|
| Test Case ทั้งหมด (TEST-PLAN.md ↔ test 1:1) | **67** รัน 67 · ถูกบล็อก 0 · ข้าม 0 |
| **ผ่าน / ไม่ผ่าน** | **66 ผ่าน / 1 ไม่ผ่าน** (98.5 %) |
| ข้อขั้นต่ำ 18 ข้อ (problem.md หัวข้อ 9) | **18/18 ผ่าน** |
| กลุ่ม 1 (กติกา · ค่าขอบ · PRI · SSE · 20 ข้อ) | 19/20 · ไม่ผ่าน TC-R4-5 (ข้อเสริม) |
| กลุ่ม 2 (ส่วนที่เหลือ · 47 ข้อ) | 47/47 |
| ข้อที่ไม่ผ่าน จัดตามสาเหตุ | เว็บผิด **0** · แผนผิด **1** (TC-R4-5) · สคริปต์ผิด **0** |
| flaky (retries 0 · รัน 3 ครั้งได้ผลเท่ากัน) | 0 |
| GIF | **67/67** ผ่านทุกเกณฑ์ (10 fps · กว้าง 960 · ≤ 3 MB · ≤ 20 s) · ใหญ่สุด 2.78 MB (TC-G5-2) · ยาวสุด 19.5 s |

**สรุปผล:** เว็บใน `BUG_MODE=0` ทำตามข้อกำหนดทุกข้อที่ทดสอบ ข้อที่ไม่ผ่านข้อเดียวเกิดจากผลที่คาดในแผนเกินข้อกำหนด จึงไม่ใช่บั๊กของเว็บ แต่เกณฑ์ปิดระยะยังไม่ผ่านทั้งหมด: **E2 ได้ 19/20 ✘** (ดูข้อ 4) จะปิดได้เมื่อเจ้าของแผนแก้ผลที่คาดของ TC-R4-5 แล้วรันข้อนั้นซ้ำ

## 2. ผลรายข้อ (67 ข้อ · เรียงตามเวลาเริ่มจริง)

"เวลา" = `duration` ของ test ใน results.json · "GIF s / MB" = ความยาวและขนาดที่ ffprobe อ่านได้ ([gif-check.txt](evidence/run/gif-check.txt)) · ✔ = ข้อขั้นต่ำ

| # | รหัส | ขั้นต่ำ | ไฟล์ | ผล | เวลา (s) | เริ่ม (UTC) | GIF | GIF s / MB | หมายเหตุ GIF |
|---|---|---|---|---|---|---|---|---|---|
| 1 | TC-R1-1 | ✔ | g1-rules | ผ่าน | 4.1 | 01:32:22 | [TC-R1-1.gif](../evidence/gif/TC-R1-1.gif) | 5.5 / 0.65 |  |
| 2 | TC-R1-2 | ✔ | g1-rules | ผ่าน | 3.8 | 01:32:26 | [TC-R1-2.gif](../evidence/gif/TC-R1-2.gif) | 5.3 / 0.70 |  |
| 3 | TC-R1-3 | ✔ | g1-rules | ผ่าน | 3.9 | 01:32:30 | [TC-R1-3.gif](../evidence/gif/TC-R1-3.gif) | 5.3 / 0.77 |  |
| 4 | TC-R1-4 | ✔ | g1-rules | ผ่าน | 3.9 | 01:32:34 | [TC-R1-4.gif](../evidence/gif/TC-R1-4.gif) | 5.7 / 0.84 |  |
| 5 | TC-R1-5 | ✔ | g1-rules | ผ่าน | 3.9 | 01:32:38 | [TC-R1-5.gif](../evidence/gif/TC-R1-5.gif) | 5.6 / 0.99 |  |
| 6 | TC-R2-1 | ✔ | g1-rules | ผ่าน | 4.2 | 01:32:42 | [TC-R2-1.gif](../evidence/gif/TC-R2-1.gif) | 6.0 / 0.96 |  |
| 7 | TC-R2-2 | ✔ | g1-rules | ผ่าน | 4.0 | 01:32:46 | [TC-R2-2.gif](../evidence/gif/TC-R2-2.gif) | 5.8 / 0.85 |  |
| 8 | TC-R2-3 | ✔ | g1-rules | ผ่าน | 3.9 | 01:32:50 | [TC-R2-3.gif](../evidence/gif/TC-R2-3.gif) | 5.8 / 0.74 |  |
| 9 | TC-R3-1 | ✔ | g1-rules | ผ่าน | 5.0 | 01:32:54 | [TC-R3-1.gif](../evidence/gif/TC-R3-1.gif) | 6.8 / 0.88 |  |
| 10 | TC-R3-2 | ✔ | g1-rules | ผ่าน | 5.0 | 01:32:59 | [TC-R3-2.gif](../evidence/gif/TC-R3-2.gif) | 6.7 / 0.95 |  |
| 11 | TC-R3-3 | ✔ | g1-rules | ผ่าน | 4.9 | 01:33:04 | [TC-R3-3.gif](../evidence/gif/TC-R3-3.gif) | 6.7 / 0.94 |  |
| 12 | TC-R4-1 | ✔ | g1-rules | ผ่าน | 3.9 | 01:33:09 | [TC-R4-1.gif](../evidence/gif/TC-R4-1.gif) | 5.7 / 0.83 |  |
| 13 | TC-R4-2 | ✔ | g1-rules | ผ่าน | 3.9 | 01:33:13 | [TC-R4-2.gif](../evidence/gif/TC-R4-2.gif) | 5.7 / 0.85 |  |
| 14 | TC-R4-3 | ✔ | g1-rules | ผ่าน | 3.9 | 01:33:17 | [TC-R4-3.gif](../evidence/gif/TC-R4-3.gif) | 5.7 / 0.89 |  |
| 15 | TC-R4-4 | ✔ | g1-rules | ผ่าน | 3.9 | 01:33:20 | [TC-R4-4.gif](../evidence/gif/TC-R4-4.gif) | 5.7 / 0.96 |  |
| 16 | TC-R4-5 |  | g1-rules | **ไม่ผ่าน** | 3.9 | 01:33:24 | [TC-R4-5.gif](../evidence/gif/TC-R4-5.gif) | 5.6 / 0.98 |  |
| 17 | TC-PRI-1 | ✔ | g1-rules | ผ่าน | 3.9 | 01:33:29 | [TC-PRI-1.gif](../evidence/gif/TC-PRI-1.gif) | 5.3 / 0.59 |  |
| 18 | TC-PRI-2 | ✔ | g1-rules | ผ่าน | 3.8 | 01:33:33 | [TC-PRI-2.gif](../evidence/gif/TC-PRI-2.gif) | 5.3 / 0.71 |  |
| 19 | TC-PRI-3 |  | g1-rules | ผ่าน | 3.9 | 01:33:36 | [TC-PRI-3.gif](../evidence/gif/TC-PRI-3.gif) | 5.3 / 0.87 |  |
| 20 | TC-SSE-1 | ✔ | g1-rules | ผ่าน | 3.4 | 01:33:40 | [TC-SSE-1.gif](../evidence/gif/TC-SSE-1.gif) | 5.2 / 0.71 |  |
| 21 | TC-AUTH-1 |  | g2a-auth | ผ่าน | 4.7 | 01:33:44 | [TC-AUTH-1.gif](../evidence/gif/TC-AUTH-1.gif) | 17.4 / 1.70 | ต่อ main + admin1 + reviewer1 + staff2 |
| 22 | TC-AUTH-2 |  | g2a-auth | ผ่าน | 1.6 | 01:33:48 | [TC-AUTH-2.gif](../evidence/gif/TC-AUTH-2.gif) | 3.3 / 0.22 |  |
| 23 | TC-G12-1 |  | g2a-auth | ผ่าน | 6.0 | 01:33:50 | [TC-G12-1.gif](../evidence/gif/TC-G12-1.gif) | 18.8 / 1.78 | ต่อ main + reviewer1 + staff1 |
| 24 | TC-G12-2 |  | g2a-auth | ผ่าน | 2.0 | 01:33:56 | [TC-G12-2.gif](../evidence/gif/TC-G12-2.gif) | 7.4 / 0.96 | ต่อ main + reviewer1 |
| 25 | TC-G12-3 |  | g2a-auth | ผ่าน | 2.3 | 01:33:58 | [TC-G12-3.gif](../evidence/gif/TC-G12-3.gif) | 10.6 / 0.48 | ต่อ main + anonymous + reviewer1 |
| 26 | TC-G12-4 |  | g2a-auth | ผ่าน | 4.2 | 01:34:00 | [TC-G12-4.gif](../evidence/gif/TC-G12-4.gif) | 11.9 / 0.84 | ต่อ main + staff1 |
| 27 | TC-STAMP-1 |  | g2a-auth | ผ่าน | 2.6 | 01:34:05 | [TC-STAMP-1.gif](../evidence/gif/TC-STAMP-1.gif) | 11.4 / 1.36 | ต่อ main + admin1 + reviewer1 |
| 28 | TC-API-1 |  | g2a-auth | ผ่าน | 12.9 | 01:34:07 | [TC-API-1.gif](../evidence/gif/TC-API-1.gif) | 14.7 / 1.31 | main อย่างเดียว (ไม่รวม reviewer1) |
| 29 | TC-SCOPE-1 |  | g2a-auth | ผ่าน | 3.9 | 01:34:20 | [TC-SCOPE-1.gif](../evidence/gif/TC-SCOPE-1.gif) | 5.8 / 0.69 |  |
| 30 | TC-BUG-1 |  | g2a-auth | ผ่าน | 3.9 | 01:34:24 | [TC-BUG-1.gif](../evidence/gif/TC-BUG-1.gif) | 5.4 / 0.69 |  |
| 31 | TC-G1-1 |  | g2b-submit | ผ่าน | 8.3 | 01:34:28 | [TC-G1-1.gif](../evidence/gif/TC-G1-1.gif) | 10.1 / 1.44 |  |
| 32 | TC-G1-2 |  | g2b-submit | ผ่าน | 2.4 | 01:34:36 | [TC-G1-2.gif](../evidence/gif/TC-G1-2.gif) | 4.2 / 1.53 |  |
| 33 | TC-G1-3 |  | g2b-submit | ผ่าน | 3.8 | 01:34:39 | [TC-G1-3.gif](../evidence/gif/TC-G1-3.gif) | 5.6 / 0.89 |  |
| 34 | TC-G2-1 |  | g2b-submit | ผ่าน | 4.1 | 01:34:42 | [TC-G2-1.gif](../evidence/gif/TC-G2-1.gif) | 5.9 / 1.05 |  |
| 35 | TC-G2-2 |  | g2b-submit | ผ่าน | 2.3 | 01:34:46 | [TC-G2-2.gif](../evidence/gif/TC-G2-2.gif) | 4.1 / 1.02 |  |
| 36 | TC-G2-3 |  | g2b-submit | ผ่าน | 4.8 | 01:34:49 | [TC-G2-3.gif](../evidence/gif/TC-G2-3.gif) | 6.6 / 1.42 |  |
| 37 | TC-G2-4 |  | g2b-submit | ผ่าน | 1.6 | 01:34:54 | [TC-G2-4.gif](../evidence/gif/TC-G2-4.gif) | 3.1 / 0.92 |  |
| 38 | TC-G2-5 |  | g2b-submit | ผ่าน | 3.3 | 01:34:55 | [TC-G2-5.gif](../evidence/gif/TC-G2-5.gif) | 5.0 / 0.58 |  |
| 39 | TC-G3-1 |  | g2b-submit | ผ่าน | 5.9 | 01:34:59 | [TC-G3-1.gif](../evidence/gif/TC-G3-1.gif) | 7.6 / 1.55 |  |
| 40 | TC-G3-2 |  | g2b-submit | ผ่าน | 2.5 | 01:35:04 | [TC-G3-2.gif](../evidence/gif/TC-G3-2.gif) | 4.2 / 0.77 |  |
| 41 | TC-RES-1 |  | g2b-submit | ผ่าน | 4.6 | 01:35:07 | [TC-RES-1.gif](../evidence/gif/TC-RES-1.gif) | 6.3 / 0.78 |  |
| 42 | TC-MOCK-1 |  | g2b-submit | ผ่าน | 7.8 | 01:35:11 | [TC-MOCK-1.gif](../evidence/gif/TC-MOCK-1.gif) | 9.3 / 1.42 |  |
| 43 | TC-DISP-1 |  | g2b-submit | ผ่าน | 4.1 | 01:35:19 | [TC-DISP-1.gif](../evidence/gif/TC-DISP-1.gif) | 5.6 / 0.88 |  |
| 44 | TC-G4-1 |  | g2c-queue | ผ่าน | 9.1 | 01:35:23 | [TC-G4-1.gif](../evidence/gif/TC-G4-1.gif) | 14.2 / 2.71 | ต่อ main + reviewer1 |
| 45 | TC-G4-2 |  | g2c-queue | ผ่าน | 4.3 | 01:35:32 | [TC-G4-2.gif](../evidence/gif/TC-G4-2.gif) | 5.7 / 1.18 |  |
| 46 | TC-G5-1 |  | g2c-queue | ผ่าน | 6.1 | 01:35:37 | [TC-G5-1.gif](../evidence/gif/TC-G5-1.gif) | 7.6 / 0.99 |  |
| 47 | TC-G5-2 |  | g2c-queue | ผ่าน | 41.7 | 01:35:43 | [TC-G5-2.gif](../evidence/gif/TC-G5-2.gif) | 19.4 / 2.78 | เร่ง ×2.22 (ต้นทาง 43.1 s) · main อย่างเดียว (ไม่รวม admin1) |
| 48 | TC-TEL-1 |  | g2c-queue | ผ่าน | 22.9 | 01:36:24 | [TC-TEL-1.gif](../evidence/gif/TC-TEL-1.gif) | 19.4 / 1.28 | เร่ง ×1.27 (ต้นทาง 24.6 s) · main อย่างเดียว (ไม่รวม staff1) |
| 49 | TC-G6-1 |  | g2c-queue | ผ่าน | 2.0 | 01:36:47 | [TC-G6-1.gif](../evidence/gif/TC-G6-1.gif) | 7.3 / 0.58 | ต่อ main + admin1 |
| 50 | TC-G6-2 |  | g2c-queue | ผ่าน | 2.1 | 01:36:49 | [TC-G6-2.gif](../evidence/gif/TC-G6-2.gif) | 11.2 / 0.80 | ต่อ main + admin1 + staff1 |
| 51 | TC-G6-3 |  | g2c-queue | ผ่าน | 2.0 | 01:36:51 | [TC-G6-3.gif](../evidence/gif/TC-G6-3.gif) | 7.4 / 0.88 | ต่อ main + admin1 |
| 52 | TC-G6-4 |  | g2c-queue | ผ่าน | 40.5 | 01:36:53 | [TC-G6-4.gif](../evidence/gif/TC-G6-4.gif) | 19.4 / 2.62 | เร่ง ×2.18 (ต้นทาง 42.3 s) · main อย่างเดียว (ไม่รวม admin1) |
| 53 | TC-G8-1 |  | g2d-review | ผ่าน | 5.3 | 01:37:34 | [TC-G8-1.gif](../evidence/gif/TC-G8-1.gif) | 10.8 / 1.97 | ต่อ main + staff1 |
| 54 | TC-G8-2 |  | g2d-review | ผ่าน | 3.4 | 01:37:39 | [TC-G8-2.gif](../evidence/gif/TC-G8-2.gif) | 7.8 / 1.15 | ต่อ main + staff1 |
| 55 | TC-G8-3 |  | g2d-review | ผ่าน | 4.9 | 01:37:43 | [TC-G8-3.gif](../evidence/gif/TC-G8-3.gif) | 11.3 / 1.57 | ต่อ main + staff1 |
| 56 | TC-G8-4 |  | g2d-review | ผ่าน | 7.9 | 01:37:48 | [TC-G8-4.gif](../evidence/gif/TC-G8-4.gif) | 9.6 / 1.31 | main อย่างเดียว (ไม่รวม admin1, staff1) |
| 57 | TC-G8-5 |  | g2d-review | ผ่าน | 5.4 | 01:37:55 | [TC-G8-5.gif](../evidence/gif/TC-G8-5.gif) | 11.2 / 1.83 | ต่อ main + staff1 |
| 58 | TC-G9-1 |  | g2d-review | ผ่าน | 7.9 | 01:38:01 | [TC-G9-1.gif](../evidence/gif/TC-G9-1.gif) | 9.6 / 0.65 | main อย่างเดียว (ไม่รวม staff1, staff2) |
| 59 | TC-G9-3 |  | g2d-review | ผ่าน | 2.3 | 01:38:09 | [TC-G9-3.gif](../evidence/gif/TC-G9-3.gif) | 4.1 / 0.77 |  |
| 60 | TC-G11-1 |  | g2d-review | ผ่าน | 4.0 | 01:38:11 | [TC-G11-1.gif](../evidence/gif/TC-G11-1.gif) | 5.4 / 0.55 |  |
| 61 | TC-G9-2 |  | g2d-review | ผ่าน | 5.4 | 01:38:15 | [TC-G9-2.gif](../evidence/gif/TC-G9-2.gif) | 14.2 / 1.01 | ต่อ main + staff1 |
| 62 | TC-G10-1 |  | g2d-review | ผ่าน | 29.7 | 01:38:20 | [TC-G10-1.gif](../evidence/gif/TC-G10-1.gif) | 19.4 / 1.20 | เร่ง ×1.62 (ต้นทาง 31.4 s) · main อย่างเดียว (ไม่รวม staff1, staff2) |
| 63 | TC-G10-2 |  | g2d-review | ผ่าน | 1.5 | 01:38:50 | [TC-G10-2.gif](../evidence/gif/TC-G10-2.gif) | 3.2 / 0.49 |  |
| 64 | TC-G10-3 |  | g2d-review | ผ่าน | 4.5 | 01:38:52 | [TC-G10-3.gif](../evidence/gif/TC-G10-3.gif) | 12.4 / 1.20 | ต่อ main + staff1 |
| 65 | TC-RES-2 |  | g2d-review | ผ่าน | 59.9 | 01:38:56 | [TC-RES-2.gif](../evidence/gif/TC-RES-2.gif) | 19.5 / 1.54 | เร่ง ×3.17 (ต้นทาง 61.7 s) · main อย่างเดียว (ไม่รวม admin1, staff1) · max_colors 32 |
| 66 | TC-LB-1 |  | g2e-infra | ผ่าน | 9.2 | 01:39:56 | [TC-LB-1.gif](../evidence/gif/TC-LB-1.gif) | 10.9 / 0.67 | main อย่างเดียว (ไม่รวม staff1) |
| 67 | TC-FO-1 |  | g2e-infra | ผ่าน | 72.4 | 01:40:05 | [TC-FO-1.gif](../evidence/gif/TC-FO-1.gif) | 19.5 / 1.94 | เร่ง ×3.81 (ต้นทาง 74.2 s) · main อย่างเดียว (ไม่รวม staff1) |


## 3. ข้อที่ไม่ผ่าน

### TC-R4-5 · `"   help   "` → INVALID · **แผนผิด** (ความรุนแรง: ต่ำ · ไม่ใช่บั๊กเว็บ)

- **คาด (TEST-PLAN §3.1):** `{"status":"INVALID","message":"help"}` · **ได้:** `data-status="INVALID"` ✔ · API `msg_len` = 4 ✔ · `result-message` (textContent) = `"   help   "` ✘
- **ข้อความ error:** `result-message (trimmed)` · `Expected: "help"` · `Received: "   help   "` ([TC-R4-5.gif](../evidence/gif/TC-R4-5.gif) บนจอเห็นเป็น `help` เพราะ HTML ยุบช่องว่าง)
- **เหตุผลที่เป็นแผนผิด:** กติกา R4 และ BR-G2 (REQUIREMENTS.md · problem.md) กำหนดแค่ว่า "นับ" L หลังตัดช่องว่างหัวท้าย เว็บก็นับแบบนั้น (L = 4 → INVALID) · DESIGN.md กำหนด `items.message` = ข้อความเต็ม และ `msg_len` = L ซึ่งเว็บทำตรง · TEST-DATA.md §2 คาดไว้แค่ `INVALID` · เงื่อนไข "แสดงข้อความหลังตัดช่องว่าง" ไม่มีในเอกสารใด แผนเพิ่มเข้ามาเอง
- **ทำไมไม่ใช่สคริปต์ผิด:** สคริปต์เทียบ textContent ตรงตัวตามที่แผนเขียน ถ้าใช้ `toHaveText` ช่องว่างจะถูกยุบก่อนเทียบ ทำให้ผ่านทั้งที่ค่าไม่ตรงแผน · ผลเหมือนกันทั้ง 3 รอบ (D05 ×2 · รันทั้งชุด)
- **ข้อเสนอ:** แก้ผลที่คาดเป็น "`data-status=INVALID` · `msg_len`=4 (ข้อความเก็บตามจริง)" แล้วรัน TC-R4-5 ซ้ำ (ทีมไม่ได้แก้เอง เพราะห้ามเปลี่ยนผลที่คาดเพื่อให้ผ่าน)

ข้ออื่นทั้ง 66 ข้อผ่าน ไม่มีข้อที่จัดเป็นเว็บผิดหรือสคริปต์ผิด

## 4. เทียบกับ Exit Criteria (TEST-PLAN.md §7.3)

| # | เกณฑ์ | ค่าจริง | ผล |
|---|---|---|---|
| E1 | ข้อขั้นต่ำ 18 ข้อ ผ่าน 100 % (18/18) | **18/18 = 100 %** | ✔ |
| E2 | กลุ่ม 1 ผ่าน 100 % (20/20) | **19/20 = 95 %** (TC-R4-5 · แผนผิด) | ✘ |
| E3 | ทุกข้อที่รัน ผ่าน ≥ 95 % (≥ 64/67) | **66/67 = 98.5 %** | ✔ |
| E4 | รันแล้ว 100 % (67/67) · ถูกบล็อก 0 | **67/67** · ถูกบล็อก 0 · ข้าม 0 | ✔ |
| E5 | บั๊กรุนแรงสูงที่เป็นเว็บผิดและยังค้าง = 0 | **0** | ✔ |
| E6 | ข้อไม่ผ่านจัดสาเหตุแล้ว 100 % | **1/1 = 100 %** (แผนผิด) | ✔ |
| E7 | GIF 67/67 · 10 fps · 960 px · ≤ 3 MB · ≤ 20 s | **67/67** · fps 10/1 ทุกไฟล์ · 960×540 · ใหญ่สุด 2.78 MB · ยาวสุด 19.50 s | ✔ |
| E8 | flaky ≤ 2 และมีบันทึกสาเหตุ | **0** | ✔ |
| E9 | FR 18/18 · BR 16/16 มี TC ที่รันแล้ว ≥ 1 | ตาราง Traceability §5 อ้าง **FR-01..18 = 18/18** · **BR-G1..G12 + BR-R1..R4 = 16/16** · ทุก TC รันแล้ว | ✔ |
| E10 | TC-G1-1 ชุด 30 ≤ 60 s · TC-FO-1 ครบ 20 ≤ 60 s · TC-SSE-1 ร่างยาวขึ้น ≥ 3 ครั้ง | **6.8 s** · **16.3 s** (ช้าสุด 4 รายการ · ฝั่งเซิร์ฟเวอร์ 15.8 s) · **12 ครั้ง** (ความยาว 0,0,10,20,…,120 · ไม่ลด · TTFT 203 ms) | ✔ |

**ผ่าน 9/10 เกณฑ์** · ไม่ผ่าน E2 เกณฑ์เดียว และสาเหตุอยู่ที่แผน ไม่ใช่เว็บ · ยังปิดระยะไม่ได้จนกว่าจะแก้ผลที่คาดของ TC-R4-5 แล้วรันซ้ำ (ตามเงื่อนไข "ต้องผ่านทุกข้อ")
เป้าหมายของ D08 (`BUG_MODE=1` ล้ม ≥ 3 กติกา) ไม่อยู่ในรายงานรอบนี้

## 5. ข้อสังเกต (ไม่ทำให้ข้อใดล้ม)

| รหัส | เรื่อง | ระดับ (§7.4) | หลักฐาน |
|---|---|---|---|
| S-01 | หลังหยุด mock-ai-1 บางรายการค้าง PROCESSING นานกว่าปกติ เพราะ NGINX รอ upstream ที่ตายแล้ว (ไม่ได้ตั้ง `proxy_connect_timeout`) · รอบจริงช้าสุด **16.3 s** · รอบลองของ D06 ได้ 40.9 s · D01 พบ 14–40 s · ทุกครั้งต่ำกว่าเพดาน 60 s และ OK attempts 1 | กลาง → ข้อสังเกตด้านเวลา (ช่วง 30–60 s) | [TC-FO-1.gif](../evidence/gif/TC-FO-1.gif) · annotation `failover` |
| O-1 | `/api/telemetry` แสดง upstream ที่ยังไม่ถูกใช้หลัง reset เป็น `down` count 0 ทั้งที่ container ทำงานอยู่ (เห็นใน TC-G12-4) · ไม่มี TC ที่ตรวจค่านี้ | กลาง (telemetry แสดงผิดความหมาย) · ต้องยืนยันกับข้อกำหนดก่อนจัดเป็นบั๊ก | [TC-G12-4.gif](../evidence/gif/TC-G12-4.gif) · notes-group2 |
| O-2 | หลัง `docker compose start mock-ai-1` NGINX ไม่ส่งงานไป :8002 ประมาณ 30 s (`fail_timeout=30s`) เป็นพฤติกรรมปกติของ NGINX | — | annotation `cleanup` ของ TC-FO-1 |
| O-3 | `build-stamp` `data-commit="nogit"` เพราะ `app/` ไม่ใช่ git repo · แผนยอมรับค่านี้ (Q-03) | — | [TC-STAMP-1.gif](../evidence/gif/TC-STAMP-1.gif) |
| O-4 | แถว NA ในรายงานมี `data-alert="none"` (บันทึกไว้ ไม่ได้ assert) | — | TC-G9-2 |

## 6. วิธีทำ GIF

- **ต้นทาง:** วิดีโอ 960×540 ของ Playwright (`video: on`) ที่ `test/e2e/test-results/<spec>-<TC>-…/video.webm` จับคู่กับ TC จาก `attachments[contentType=video/webm]` ใน results.json (67/67 มีวิดีโอ · mtime 08:32–08:41 น. เวลาไทย ตรงกับรอบที่รายงาน)
- **คำสั่งแปลง** (ตามที่บล็อก D07 กำหนด): `fps=10,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=none` · ก่อนเข้าตัวกรองนี้ ทุกคลิปผ่าน `scale=960:540,setsar=1,setpts=(PTS-STARTPTS)/<speed>` แล้ว `concat`
- **หลายบัญชี:** ถ้า test เปิด context ของบัญชีอื่นด้วย (`video-<บัญชี>/page@*.webm`) และวิดีโอหลักรวมกับวิดีโอของบัญชีอื่นยาวไม่เกิน 19.5 s จะต่อเรียงกันเป็น main → บัญชีอื่นตามลำดับตัวอักษร (16 ข้อ ดูคอลัมน์ "หมายเหตุ GIF") · ถ้ารวมแล้วเกิน 19.5 s จะใช้วิดีโอหลักอย่างเดียว (10 ข้อที่ระบุ "main อย่างเดียว") วิดีโอเต็มของบัญชีอื่นยังอยู่ใน `test-results/`
- **ข้อที่ยาวเกิน 20 s · เร่งด้วย `setpts`** (ไม่ได้ตัดช่วง จึงเห็นตั้งแต่ต้นจนจบ): TC-TEL-1 ×1.27 (24.6 → 19.4 s) · TC-G10-1 ×1.62 (31.4 → 19.4 s) · TC-G6-4 ×2.18 (42.3 → 19.4 s) · TC-G5-2 ×2.22 (43.1 → 19.4 s) · TC-RES-2 ×3.17 (61.7 → 19.5 s) · TC-FO-1 ×3.81 (74.2 → 19.5 s) · ตัวคูณ = ⌈ความยาวต้นทาง / 19.5⌉ (ปัดทศนิยม 2 ตำแหน่ง) · ตอนดู GIF ของ 6 ข้อนี้ ช่วงรอ (เช่น รอ 10 s · รอ P ถึง 0) จะเห็นเร็วกว่าเวลาจริง ให้ใช้เวลาจริงจากคอลัมน์ "เวลา" และ annotation
- **ข้อที่เกิน 3 MB:** TC-RES-2 (300 แถว) ลด `max_colors` จาก 64 เป็น 32 แล้วได้ 1.54 MB · ไม่มีข้อใดต้องลด fps
- **TC-SSE-1:** ใน [TC-SSE-1.gif](../evidence/gif/TC-SSE-1.gif) เฟรม 7–18 (0.7–1.8 s) สถานะเป็น `PROCESSING` · "คำตอบร่าง (กำลังสตรีม…)" และ `reply-draft` ยาวขึ้นทีละช่วงจาก 0 ถึง 120 ตัว แล้วเปลี่ยนเป็น `OK` · ภาพเฟรมเรียงต่อกันอยู่ที่ [TC-SSE-1-gif-frames.png](evidence/run/TC-SSE-1-gif-frames.png)
- **ตรวจ:** `ffprobe -count_frames` ทุกไฟล์ (width · avg_frame_rate · nb_read_frames · duration · size) → [gif-check.txt](evidence/run/gif-check.txt) ผล **67 PASS / 0 FAIL**
- **ทำซ้ำ:** `python3 -I test/e2e/scripts/make-gifs.py test/evidence/run/results.json evidence/gif test/evidence/run/gif-plan.json` (รันจาก `/workspace/plans/supporttriage`)

## 7. แก้แผนแล้วรันซ้ำ (เพิ่มหลัง D08 · ผลในหัวข้อ 1–6 คงเดิม)

ผลในหัวข้อ 1–6 เป็นผลของรอบ D07 จึงไม่แก้ หัวข้อนี้บันทึกการแก้ผลที่คาดของ TC-R4-5 ตามข้อเสนอในหัวข้อ 3 แล้วรันซ้ำวันที่ 20 ธันวาคม 2026 ในโหมดจำลอง `BUG_MODE=0` ด้วย Chromium 1 worker และ retries 0 ไม่ได้แก้เว็บ

| Test Case | สิ่งที่แก้ | รันซ้ำเฉพาะข้อ (2 รอบติดกัน) |
|---|---|---|
| TC-R4-5 (แผนผิด) | [TEST-PLAN.md](TEST-PLAN.md) แถว TC-R4-5 และประวัติการแก้ RT-01: `result-message` = ข้อความตามที่ส่ง `   help   ` ตาม DESIGN.md (`items.message` เก็บข้อความเต็ม) และเพิ่มตรวจ `msg_len` = 4 (L หลังตัดช่องว่าง) · สคริปต์ `e2e/helpers/data.ts` และ `e2e/tests/g1-rules.spec.ts` แก้ตาม | ผ่าน 2/2 · [run1](evidence/retest/run1.log) · [run2](evidence/retest/run2.log) · [TC-R4-5-retest.gif](../evidence/gif/TC-R4-5-retest.gif) |

**Regression ทั้งชุดหลังแก้:** [ผ่าน 67/67](evidence/retest/regression-full.log) · ไม่ผ่าน 0 · ข้าม 0 · flaky 0 · ใช้ 566.2 วินาที เริ่ม 02:03:02 UTC ([results-regression.json](evidence/retest/results-regression.json))

| เกณฑ์ออก | ก่อนแก้ | หลังแก้ |
|---|---|---|
| E2 กลุ่ม 1 ผ่าน 20/20 | 19/20 ✘ | 20/20 ✔ |
| E3 ทุกข้อผ่าน ≥ 95 % | 66/67 ✔ | 67/67 ✔ |
| BUG-HUNT (D08 · `BUG_MODE=1` ล้ม ≥ 3 กติกา) | ไม่อยู่ในรอบนี้ | จับได้ 3/3 (R1 · R3 · G3) ✔ ([BUG-HUNT.md](BUG-HUNT.md)) |

**สรุปหลังรันซ้ำ:** ผ่านเกณฑ์ออกครบ 10/10 ข้อ (E1–E10) จึงปิดระยะ D ได้

### 7.1 รันซ้ำรอบ 2 หลังเปลี่ยนวิธีอ่าน commit ของ build-stamp

วันที่ 20 ธันวาคม 2026 `app/web/lib/git-commit.ts` เปลี่ยนให้ build-stamp อ่าน commit จากโฟลเดอร์ `.git` ของ repository ที่ `docker-compose.yml` mount แบบอ่านอย่างเดียว เมื่อไม่ได้ตั้ง `GIT_COMMIT` จึงเปิดด้วย 3 คำสั่งตาม README แล้วได้ commit จริงแทน `nogit`

- ตรวจด้วย clone ใหม่ของ repository: `cp .env.example .env && docker compose up -d --build` แล้ว `/api/health` ตอบใน 30 วินาที · `build-stamp` แสดง `data-commit` ตรงกับ `git rev-parse --short HEAD` · `tsc --noEmit` ผ่าน
- **Regression ทั้งชุด:** [ผ่าน 67/67](evidence/retest/regression2.log) · ไม่ผ่าน 0 · flaky 0 · 734.7 วินาที เริ่ม 07:49:33 UTC ([results-regression2.json](evidence/retest/results-regression2.json))
