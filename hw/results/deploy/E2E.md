# C1 · ส่ง 10 ข้อความแรกของ ORDER ผ่านเว็บ (โหมด GPU) · `hw-29b-axq9g1`

- เว็บ: Docker Compose บนเครื่องเรา `AI_MODE=gpu` `AI_MODEL=trained` → SSH tunnel `127.0.0.1:18081` → NGINX `least_conn` :8080 บนเครื่องเช่า Vast.ai `66806736` (ระบบแบบที่ 3 · vLLM 8001 = GPU 0 · 8002 = GPU 1)
- เปิดเว็บที่พอร์ต host 3431 (container 3430) ชั่วคราว เพราะเว็บของแทร็ก A ยังใช้ 3430 อยู่ระหว่างวัดโหลดของเครื่อง A
- build-stamp: `hw-29b-axq9g1 · gpu · 65eb502 · 2026-12-19 16:40:28 UTC · instance 66806736 · nonce axq9g1jdl41z`
- ผู้ส่ง: staff1 (U1) · ส่งชุดเดียว 10 บรรทัด (batch 1) · ได้สถานะครบใน 5.7 วินาที · ภาพหน้าจอเคลื่อนไหว `evidence/gif/gpu-e2e.gif`
- ORDER = `sorted(ids, key=sha256(f"axq9g1jdl41z:{id}"))` จาก `hidden_eval/manifest.csv` · 10 รายการแรก (ตรงกับ 10 บรรทัดแรกของ `predictions.jsonl`)

| # | id | request_id | x_upstream | กลุ่ม GPU | สถานะ | หมวด | เจตนา | ความมั่นใจ | attempts |
|---|---|---|---|---|---|---|---|---|---|
| 1 | eb4d3aa4 | `34bfc51457e372bd88210e55224241e4` | `127.0.0.1:8002` | GPU1 (8002) | OK | ORDER | place_order | 99 | 1 |
| 2 | 4be32bb9 | `3e8527e4f078d36823befec8c5ef009b` | `127.0.0.1:8001` | GPU0 (8001) | OK | FEEDBACK | complaint | 99 | 1 |
| 3 | a078cd64 | `2957304bd493c905cf089332ba1518b6` | `127.0.0.1:8001` | GPU0 (8001) | OK | ACCOUNT | create_account | 99 | 1 |
| 4 | 2fef7f26 | `c5ccb64ef9b7bd1cb13ac0a4290cfcbd` | `127.0.0.1:8002` | GPU1 (8002) | ALERT | CANCEL | check_cancellation_fee | 99 | 1 |
| 5 | 656862d7 | `9e7ddf4987f9d625f6f5cc33d29fb573` | `127.0.0.1:8002` | GPU1 (8002) | ALERT | PAYMENT | payment_issue | 99 | 1 |
| 6 | ae60c46b | `c2cec80aaefc9a7733d186fbd696e060` | `127.0.0.1:8001` | GPU0 (8001) | OK | SUBSCRIPTION | newsletter_subscription | 99 | 1 |
| 7 | 3ba4aece | `bb01261e52a38bfc6931e34140eea3be` | `127.0.0.1:8001` | GPU0 (8001) | OK | SHIPPING | set_up_shipping_address | 99 | 1 |
| 8 | f813761a | `1f705adc779b8646d956b346b14f46d8` | `127.0.0.1:8002` | GPU1 (8002) | OK | SHIPPING | set_up_shipping_address | 99 | 1 |
| 9 | 244c56ae | `06dab302f77e542bb2fa10718da3cf2c` | `127.0.0.1:8002` | GPU1 (8002) | OK | ORDER | change_order | 99 | 1 |
| 10 | 94a51f07 | `58207ea1133918e0a1bdb080cb7ccdab` | `127.0.0.1:8001` | GPU0 (8001) | ALERT | PAYMENT | payment_issue | 99 | 1 |

กระจายงาน: GPU0 5 รายการ · GPU1 5 รายการ · ทุก `request_id` พบใน `results/serving/nginx_access.log` ครบ 10/10 (`grep -c` = 10)

## /telemetry (admin1) หลังส่ง

| upstream | สถานะ | คำตอบสำเร็จ |
|---|---|---|
| `127.0.0.1:8001` | up | 5 |
| `127.0.0.1:8002` | up | 5 |

build-stamp หน้า telemetry: `hw-29b-axq9g1 · gpu · 65eb502 · 2026-12-19 16:40:33 UTC · instance 66806736 · nonce axq9g1jdl41z`
