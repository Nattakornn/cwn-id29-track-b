## Validation

| Model | M | macro_f1_category | acc_intent (%) | json_valid_pct (%) |
|---|---:|---:|---:|---:|
| baseline | 800 | 0.922 | 84.0 | 100.0 |
| trained | 800 | 0.999 | 99.5 | 100.0 |

ตารางด้านบนสร้างด้วย `python3 ai/eval/compute_metrics.py --write-compare` จาก `results/train/val_predictions.jsonl` (800 ข้อความ · โมเดลเดียวกันกับที่ใช้วัดชุดวัดผลลับ · prompt sha เดียวกัน · `temperature = 0`) และตรวจซ้ำได้ด้วย `--check-compare`

# COMPARE · SupportTriage แทร็ก B · `hw-29b-axq9g1`

ขั้น M4 · เปรียบเทียบ `Qwen/Qwen3-4B-Instruct-2507` + LoRA ที่เทรน (`trained`) กับโมเดลฐานไม่มี adapter (`baseline` = Baseline ของโจทย์) ผ่าน vLLM ชุดเดียวกัน (ระบบแบบที่ 3 หลัง NGINX)

## 1 · validation (800 ข้อความ)

| ตัวชี้วัด | baseline | trained | ส่วนต่าง | เกณฑ์ |
|---|---:|---:|---:|---|
| macro_f1_category | 0.922 | **0.999** | **+0.077** | ≥ 0.850 ✅ · ส่วนต่าง ≥ 0.05 ✅ |
| acc_intent (%) | 84.0 | **99.5** | +15.5 | – |
| json_valid_pct (%) | 100.0 | 100.0 | 0 | – |

- ราย category ของ trained (`--per-category`): 10 จาก 11 หมวดได้ F1 = 1.000 · SHIPPING F1 = 0.992 (fp 1) · ไม่มี fn ในหมวดใด
- baseline สับสนหมวดที่ความหมายใกล้กันของ Dataset: DELIVERY ↔ SHIPPING/ORDER · CANCEL (ค่าธรรมเนียมยกเลิก) ↔ PAYMENT/REFUND · FEEDBACK (complaint) ↔ REFUND/CONTACT ซึ่ง LoRA เรียนขอบเขตหมวดตาม label ของ Dataset ได้

## 2 · ชุดวัดผลลับ (200 ข้อความ · ไม่มีเฉลยบนเครื่องเรา)

- ไฟล์ครบ 200/200 ทั้ง 2 รอบ · error 0 · `json_valid_pct` 100.0 ทั้ง 2 โมเดล · มี `logprobs` ทุกบรรทัด (`compute_metrics.py --hidden`)
- 2 โมเดลตอบ category ต่างกัน 19 ข้อความ และ intent ต่างกัน 41 ข้อความ · อ่านทั้ง 19 ข้อความที่ category ต่างกันแล้ว คำตอบของ trained ตรงความหมายทุกข้อ เช่น `2fef7f26` "what are the withdrawal charged?" → trained CANCEL/check_cancellation_fee · baseline PAYMENT/payment_issue · `904809b4` "where to see how long it takes for my order to arrive?" → trained DELIVERY/delivery_period · baseline ORDER/track_order

### รายการที่ดูด้วยตาแล้วโมเดลที่เทรนตอบผิด

อ่านคำตอบ category/intent ของ trained ครบทั้ง 200 ข้อความเทียบกับข้อความลูกค้า **ไม่พบข้อที่ category หรือ intent ผิดชัดเจน** · ข้อที่กำกวม (ตอบได้มากกว่า 1 แบบตามความหมาย แต่ trained เลือกแบบที่ Dataset มักใช้) เช่น `4a11…` "find the bills from {{Person Name}}" → check_invoice (อาจเป็น get_invoice) · `1389…` "inform of an issue with sign-up" → registration_problems

ข้อผิดที่พบด้วยตาอยู่ที่ช่อง `reply` ซึ่งไม่ใช่ตัวชี้วัดของโจทย์:

| กลุ่มสาเหตุ | จำนวน | ตัวอย่าง | สาเหตุ |
|---|---:|---|---|
| ก · `reply` ถูกตัดกลางประโยค | 181/200 ของ trained (baseline 0/200) | `eb4d3aa4` "acquire several products" → reply จบที่ "…This will allow me to provide you" (298 ตัวอักษร) | เป้าหมายตอนเทรนคือ `response[:300]` (ดู `prompt.md` และ `DATA-CARD.md`) โมเดลจึงเรียนให้หยุดที่ ~300 ตัวอักษรแม้กลางประโยค · แก้ได้โดยตัดเป้าหมายที่ขอบประโยคสุดท้ายก่อน 300 ตัวอักษร |

## 3 · Overfitting หรือไม่

| จุด | train_loss | val_loss |
|---|---:|---:|
| step 0 / epoch 0 | 2.808 (step 1) | 2.886 |
| step 500 / epoch 1 | 0.354 (step 501) | 0.488 |
| step 1000 / epoch 2 | ~0.43–0.48 (step 701–901) | **0.460** |

- `val_loss` ยังลดลงจาก epoch 1 → 2 (0.488 → 0.460) ไม่มีช่วงที่ val_loss ขึ้น · `train_loss` ช่วงท้ายอยู่ระดับเดียวกับ `val_loss` (ช่องว่างไม่ถึง 0.05)
- **ไม่พบ overfitting** ในการเทรน 2 epoch (1,000 step · 2 GPU) · ความแม่นบน validation สูงมาก (0.999) เพราะข้อความของ Dataset เป็นแม่แบบที่ซ้ำรูปแบบกันมาก ไม่ใช่เพราะจำชุดเทรน (split ตรวจแล้วว่าไม่มีข้อความซ้ำกับชุดวัดผลลับ)
