"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { toLogin } from "@/components/api";

type Saved = { batch_id: number; items: { id: number; line_no: number; status: string }[] };

export default function SubmitPage() {
  const [text, setText] = useState("");
  const [urgent, setUrgent] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<Saved | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSaved(null);
    try {
      // The server checks G1 G2 G3 G6; the page only shows its answer.
      const response = await fetch("/api/submit", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines: text, urgent }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 201) {
        setSaved(data as Saved);
        setText("");
        setUrgent(false);
        return;
      }
      if (response.status === 401) return toLogin();
      const retry = response.headers.get("Retry-After");
      setError(data.error || (response.status === 429 && retry
        ? `คิวเต็ม ลองใหม่ใน ${retry} วินาที` : response.status === 403 ? "ไม่มีสิทธิ์ส่งงาน" : "ส่งงานไม่สำเร็จ"));
    } catch {
      setError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <h1>ส่งข้อความลูกค้า</h1>
      <form onSubmit={send}>
        <label htmlFor="submit-text">ข้อความ (1 บรรทัดต่อ 1 ข้อความ · ชุดละไม่เกิน 30 ข้อความ · ข้อความละไม่เกิน 500 ตัวอักษร)</label>
        <textarea id="submit-text" data-testid="submit-text" rows={14} value={text}
          onChange={e => setText(e.target.value)} placeholder="วางข้อความลูกค้า บรรทัดละ 1 ข้อความ" />
        <label className="check">
          <input type="checkbox" data-testid="submit-urgent" checked={urgent}
            onChange={e => setUrgent(e.target.checked)} />
          งานด่วน (ชุดด่วนไม่เกิน 5 ข้อความ)
        </label>
        <div className="row">
          <button className="btn" type="submit" data-testid="submit-send" disabled={busy}>ส่งงาน</button>
          <Link href="/results">ดูผลการจัดหมวด</Link>
        </div>
      </form>
      {error && <div className="error" role="alert" data-testid="submit-error">{error}</div>}
      {saved && (
        <div className="success" data-testid="submit-ok" data-batch-id={saved.batch_id} data-count={saved.items.length}>
          รับงานแล้ว {saved.items.length} ข้อความ (ชุดที่ {saved.batch_id}) · <Link href="/results">ไปหน้าผล</Link>
        </div>
      )}
    </div>
  );
}
