"use client";
import { useState, type FormEvent } from "react";
import { STATUS_LABELS } from "./StatusBadge";

const CHOICES = ["OK", "WARN", "ALERT", "INVALID", "ERROR"] as const;

type Props = {
  item: { id: number | string; line_no: number; status: string; original_status: string | null };
  onClose: () => void;
  onSaved: () => void;
};

// G8 is checked only by POST /api/override; the dialog shows the server's answer.
export function OverrideDialog({ item, onClose, onSaved }: Props) {
  const [status, setStatus] = useState<string>(CHOICES.includes(item.status as never) ? item.status : "OK");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/override", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item_id: String(item.id), status, reason }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        onSaved();
        return;
      }
      setError(data.error || (response.status === 403 ? "ไม่มีสิทธิ์แก้ป้าย" : "แก้ป้ายไม่สำเร็จ"));
    } catch {
      setError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="override-title"
        data-testid="override-dialog" data-item-id={item.id} onClick={e => e.stopPropagation()}>
        <h2 id="override-title">แก้ป้ายรายการ #{item.id}</h2>
        <p className="muted">
          ป้ายปัจจุบัน {item.status} · ป้ายเดิมของระบบ {item.original_status ?? item.status}
        </p>
        <form onSubmit={submit}>
          <label htmlFor="override-status">ป้ายใหม่</label>
          <select id="override-status" data-testid="override-status" value={status}
            onChange={e => setStatus(e.target.value)}>
            {CHOICES.map(choice => (
              <option key={choice} value={choice}>{choice} · {STATUS_LABELS[choice]}</option>
            ))}
          </select>
          <label htmlFor="override-reason">เหตุผล (อย่างน้อย 10 ตัวอักษร)</label>
          <textarea id="override-reason" data-testid="override-reason" rows={3} value={reason}
            onChange={e => setReason(e.target.value)} />
          {error && <div className="error" role="alert" data-testid="override-error">{error}</div>}
          <div className="row">
            <button className="btn" type="submit" data-testid="override-submit" disabled={busy}>บันทึก</button>
            <button className="btn ghost" type="button" data-testid="override-cancel" onClick={onClose}>ยกเลิก</button>
          </div>
        </form>
      </div>
    </div>
  );
}
