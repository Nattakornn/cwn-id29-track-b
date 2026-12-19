# DATA-CARD · SupportTriage (ข้อ 5 · แทร็ก B · `hw-29b-axq9g1`)

| เรื่อง | ค่า |
|---|---|
| Dataset | [`bitext/Bitext-customer-support-llm-chatbot-training-dataset`](https://huggingface.co/datasets/bitext/Bitext-customer-support-llm-chatbot-training-dataset) split `train` (26,872 แถว) |
| สัญญาอนุญาต | cdla-sharing-1.0 (Community Data License Agreement – Sharing, Version 1.0) — ตรวจจากหน้า Dataset บน Hugging Face |
| คอลัมน์ที่ใช้ | `instruction` (ข้อความลูกค้า = input) · `category` · `intent` · `response` (ตัด 300 ตัวอักษรแรกเป็น `reply`) |
| SEED | `4244117970` = `int(sha256("axq9g1jdl41z")[:8], 16)` |
| กองเทรน | i mod 10 = 0–7 → 21,498 แถว |
| กอง validation | i mod 10 = 8 → 2,687 แถว |
| ห้ามใช้ | i mod 10 = 9 → 2,687 แถว (ไม่ถูกเลือก ตรวจด้วย assert) |
| ชุดเทรน | `sorted(random.Random(SEED).sample(กองเทรน, 8000))` → **8,000 แถว** |
| Validation | `sorted(random.Random(SEED).sample(กอง validation, 800))` → **800 แถว** |
| `split.json` | `id` = เลขแถว i · `sha256` = sha256 ของ `instruction` (UTF-8 ตัดช่องว่างหัวท้าย) |
| เป้าหมายตอนเทรน | `{"category": ..., "intent": ..., "reply": response[:300]}` (ตัวแทนค่าเช่น `{{Order Number}}` คงไว้) |
| system prompt | sha256 `8788a1e6e317089e…` (ดู `prompt.md`) |
| ความยาว `instruction` (train) | min 11 · median 48 · max 92 ตัวอักษร |
| ความยาว `reply` (train) | min 57 · median 300 · max 300 ตัวอักษร |
| ข้อความซ้ำ | ข้อความใน train+val ที่ตรงกับข้อความในแถว i mod 10 = 9 ทั้งข้อความ: 246 · ซ้ำกันเองภายใน train+val: 402 |

## จำนวนแยกตามหมวด (`category` · 11 หมวด)

| `category` | train | validation |
|---|---:|---:|
| `ACCOUNT` | 1,765 | 189 |
| `ORDER` | 1,262 | 129 |
| `REFUND` | 866 | 76 |
| `CONTACT` | 610 | 62 |
| `INVOICE` | 609 | 64 |
| `PAYMENT` | 596 | 42 |
| `FEEDBACK` | 568 | 55 |
| `DELIVERY` | 582 | 62 |
| `SHIPPING` | 591 | 66 |
| `SUBSCRIPTION` | 270 | 28 |
| `CANCEL` | 281 | 27 |
| **รวม** | **8,000** | **800** |

## จำนวนแยกตามเจตนา (`intent` · 27 เจตนา)

| `category` | `intent` | train | validation |
|---|---|---:|---:|
| `ACCOUNT` | `create_account` | 293 | 30 |
| `ACCOUNT` | `delete_account` | 291 | 27 |
| `ACCOUNT` | `edit_account` | 296 | 31 |
| `ACCOUNT` | `recover_password` | 284 | 32 |
| `ACCOUNT` | `registration_problems` | 313 | 39 |
| `ACCOUNT` | `switch_account` | 288 | 30 |
| `ORDER` | `cancel_order` | 318 | 37 |
| `ORDER` | `change_order` | 296 | 30 |
| `ORDER` | `place_order` | 325 | 33 |
| `ORDER` | `track_order` | 323 | 29 |
| `REFUND` | `check_refund_policy` | 293 | 28 |
| `REFUND` | `get_refund` | 275 | 27 |
| `REFUND` | `track_refund` | 298 | 21 |
| `CONTACT` | `contact_customer_service` | 305 | 31 |
| `CONTACT` | `contact_human_agent` | 305 | 31 |
| `INVOICE` | `check_invoice` | 308 | 33 |
| `INVOICE` | `get_invoice` | 301 | 31 |
| `PAYMENT` | `check_payment_methods` | 298 | 21 |
| `PAYMENT` | `payment_issue` | 298 | 21 |
| `FEEDBACK` | `complaint` | 283 | 27 |
| `FEEDBACK` | `review` | 285 | 28 |
| `DELIVERY` | `delivery_options` | 279 | 34 |
| `DELIVERY` | `delivery_period` | 303 | 28 |
| `SHIPPING` | `change_shipping_address` | 303 | 35 |
| `SHIPPING` | `set_up_shipping_address` | 288 | 31 |
| `SUBSCRIPTION` | `newsletter_subscription` | 270 | 28 |
| `CANCEL` | `check_cancellation_fee` | 281 | 27 |
| **รวม** | | **8,000** | **800** |

## ข้อจำกัด

- ข้อความเป็นภาษาอังกฤษสังเคราะห์ มีคำสะกดผิดตามต้นฉบับ ไม่มีข้อมูลส่วนบุคคลจริง (ใช้ตัวแทนค่า `{{...}}`)
- `reply` ถูกตัดที่ 300 ตัวอักษร จึงอาจจบกลางประโยค (คุณภาพของ `reply` ไม่คิดเป็นตัวชี้วัด)
- แถว i mod 10 = 9 (ชุดวัดผลลับมาจากกองนี้) ไม่ถูกใช้ในการเทรน เลือก checkpoint หรือปรับ prompt
