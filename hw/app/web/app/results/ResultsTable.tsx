"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { OverrideDialog } from "@/components/OverrideDialog";
import { toLogin } from "@/components/api";

export type ResultItem = {
  id: number | string; batch_id: number; unit_id: string; urgent: boolean; line_no: number;
  message: string; msg_len: number; received_at: string; status: string; original_status: string | null;
  seq: number | null; attempts: number; upstream: string | null; request_id: string | null;
  category: string | null; intent: string | null; conf_pct: number | null; reply_len: number | null;
  ttft_ms: number | null; finished_at: string | null;
};

const POLL_MS = 2000;
const PENDING = new Set(["QUEUED", "PROCESSING"]);

export function ResultsTable({ canOverride }: { canOverride: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState<ResultItem[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<ResultItem | null>(null);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const response = await fetch("/api/results", { cache: "no-store" });
      if (response.status === 401 || response.status === 403) return toLogin();
      if (!response.ok) throw new Error(String(response.status));
      const data = await response.json();
      setItems(data.items ?? []); // already newest first from the server
      setError("");
    } catch {
      setError("โหลดผลไม่สำเร็จ กำลังลองใหม่");
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  const open = (id: ResultItem["id"]) => router.push(`/results/${id}`);

  return (
    <>
      <p className="muted" data-testid="results-count" data-count={items?.length ?? 0}>
        {items === null ? "กำลังโหลด…" : `ทั้งหมด ${items.length} รายการ · อัปเดตทุก 2 วินาที`}
      </p>
      {error && <div className="error">{error}</div>}
      <table data-testid="results-table">
        <thead>
          <tr>
            <th>#</th><th>ทีม</th><th>ลำดับ</th><th>ข้อความ</th><th>หมวด</th><th>เจตนา</th>
            <th className="num">ความมั่นใจ</th><th>สถานะ</th><th>ป้ายเดิม</th>
            <th className="num">seq</th><th className="num">ครั้ง</th><th>upstream</th>
            {canOverride && <th>แก้ป้าย</th>}
          </tr>
        </thead>
        <tbody>
          {items?.map(item => {
            const original = item.original_status ?? (PENDING.has(item.status) ? "" : item.status);
            return (
              <tr key={item.id} className="clickable" data-testid="result-row"
                data-id={item.id} data-href={`/results/${item.id}`}
                data-item={item.line_no} data-unit={item.unit_id} data-urgent={String(!!item.urgent)}
                data-status={item.status} data-original-status={original}
                data-seq={item.seq ?? ""} data-attempts={item.attempts ?? 0}
                data-upstream={item.upstream ?? ""} data-request-id={item.request_id ?? ""}
                data-category={item.category ?? ""} data-intent={item.intent ?? ""}
                data-conf-pct={item.conf_pct ?? ""} data-batch={item.batch_id}
                onClick={() => open(item.id)}>
                <td><Link href={`/results/${item.id}`} data-testid="result-link"
                  onClick={e => e.stopPropagation()}>{item.id}</Link></td>
                <td>{item.unit_id}</td>
                <td>{item.line_no}{item.urgent && <> <span className="tag">ด่วน</span></>}</td>
                <td className="msg" data-testid="result-message">{item.message}</td>
                <td data-testid="result-category">{item.category ?? "—"}</td>
                <td data-testid="result-intent">{item.intent ?? "—"}</td>
                <td className="num" data-testid="result-conf">{item.conf_pct ?? "—"}</td>
                <td><StatusBadge status={item.status} /></td>
                <td>{item.original_status && item.original_status !== item.status
                  ? <StatusBadge status={item.original_status} /> : <span className="muted">—</span>}</td>
                <td className="num">{item.seq ?? ""}</td>
                <td className="num">{item.attempts}</td>
                <td>{item.upstream ?? ""}</td>
                {canOverride && (
                  <td>
                    <button type="button" className="btn small" data-testid="override-open"
                      disabled={PENDING.has(item.status)}
                      onClick={e => { e.stopPropagation(); setEditing(item); }}>แก้ป้าย</button>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {items?.length === 0 && <p className="muted">ยังไม่มีรายการ</p>}
      {editing && (
        <OverrideDialog item={editing} onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); void load(); }} />
      )}
    </>
  );
}
