# ผลเปรียบเทียบ Playwright ตามรหัส TC

ตรวจชื่อเคส ไฟล์ โปรเจกต์ และแท็กตรงกันครบ 67 ข้อ รันข้อละครั้งทั้งสองรอบ

| ชุด | จำนวน | ผ่าน BUG_MODE=0 | ผ่าน BUG_MODE=1 | ผลเปลี่ยน |
|---|---:|---:|---:|---:|
| ทั้งหมด | 67 | 66 | 57 | 9 |
| กลุ่ม 1 | 20 | 19 | 15 | 4 |
| ข้อขั้นต่ำ | 18 | 18 | 14 | 4 |
| กลุ่ม 2 | 47 | 47 | 42 | 5 |

## ผลเปลี่ยน 9 ข้อ

| TC | BUG_MODE=0 | BUG_MODE=1 | ชื่อการทดสอบ |
|---|---|---|---|
| TC-R1-2 | passed | failed | R1 money conf 75 at line → ALERT |
| TC-R1-4 | passed | failed | R1 money category CANCEL 75 → ALERT |
| TC-R1-5 | passed | failed | R1 money category PAYMENT 75 → ALERT |
| TC-R3-2 | passed | failed | R3 reply draft 20 chars at line → OK |
| TC-G3-1 | passed | failed | urgent batches of 4 and 5 are accepted · data-urgent="true" |
| TC-G4-1 | passed | failed | at most 4 urgent in a row while normal items wait (4 : 1) |
| TC-G4-2 | passed | failed | no normal item waiting → any number of urgent in a row |
| TC-TEL-1 | passed | failed | telemetry-pending = P (normal QUEUED + PROCESSING only) |
| TC-G6-4 | passed | failed | queue full: urgent batch still accepted and not counted in P |

## ผลคงเดิม

- failed ทั้งสองรอบ 1 ข้อ ได้แก่ TC-R4-5
- passed ทั้งสองรอบ 57 ข้อ ได้แก่ TC-R1-1, TC-R1-3, TC-R2-1, TC-R2-2, TC-R2-3, TC-R3-1, TC-R3-3, TC-R4-1, TC-R4-2, TC-R4-3, TC-R4-4, TC-PRI-1, TC-PRI-2, TC-PRI-3, TC-SSE-1, TC-AUTH-1, TC-AUTH-2, TC-G12-3, TC-G12-4, TC-STAMP-1, TC-API-1, TC-SCOPE-1, TC-BUG-1, TC-G12-1, TC-G12-2, TC-G1-1, TC-G1-2, TC-G1-3, TC-G2-1, TC-G2-2, TC-G2-3, TC-G2-4, TC-G2-5, TC-G3-2, TC-RES-1, TC-MOCK-1, TC-DISP-1, TC-G5-1, TC-G5-2, TC-G6-1, TC-G6-2, TC-G6-3, TC-G8-3, TC-G8-4, TC-G8-5, TC-G9-2, TC-RES-2, TC-G8-1, TC-G8-2, TC-G9-1, TC-G9-3, TC-G11-1, TC-G10-1, TC-G10-2, TC-G10-3, TC-LB-1, TC-FO-1

เทียบ [ผลปกติ](../run/results-full-bugmode0.json) กับ [ผลเปิดบั๊ก](results.json) ด้วย `python3 compare.py`
