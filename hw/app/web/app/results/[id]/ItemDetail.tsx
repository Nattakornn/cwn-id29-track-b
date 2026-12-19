"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { toLogin } from "@/components/api";

type Item = {
  id: number | string; unit_id: string; urgent: boolean; line_no: number; message: string;
  status: string; original_status: string | null; seq: number | null; attempts: number;
  upstream: string | null; request_id: string | null; category: string | null; intent: string | null;
  conf_pct: number | null; reply_len: number | null; reply_draft: string | null; ttft_ms: number | null;
  received_at: string; finished_at: string | null;
};
type StreamRow = { id: string | number; status: string; reply_draft: string | null; ttft_ms: number | null; attempts: number };

const PENDING = new Set(["QUEUED", "PROCESSING"]);

export function ItemDetail({ id }: { id: string }) {
  const [item, setItem] = useState<Item | null>(null);
  const [draft, setDraft] = useState("");
  const [ttft, setTtft] = useState<number | null>(null);
  const [updates, setUpdates] = useState(0);
  const [live, setLive] = useState(false);
  const [error, setError] = useState("");
  const streamed = useRef(false);

  const load = useCallback(async () => {
    const response = await fetch(`/api/items/${id}`, { cache: "no-store" });
    if (response.status === 401 || response.status === 403) return toLogin();
    if (!response.ok) { setError("ไม่พบรายการ"); return; }
    const { item } = (await response.json()) as { item: Item };
    setItem(item);
    // A finished item shows the full draft and ttft from the database straight away.
    // While streaming, the SSE events are newer than this snapshot.
    if (!streamed.current || !PENDING.has(item.status)) setDraft(item.reply_draft ?? "");
    if (item.ttft_ms && item.ttft_ms > 0) setTtft(item.ttft_ms);
  }, [id]);

  useEffect(() => {
    void load();
    const source = new EventSource(`/api/items/${id}/stream`);
    const apply = (event: MessageEvent) => {
      const row = JSON.parse(event.data) as StreamRow;
      streamed.current = true;
      setDraft(row.reply_draft ?? "");
      if (row.ttft_ms && row.ttft_ms > 0) setTtft(row.ttft_ms);
      setItem(prev => (prev ? { ...prev, status: row.status, attempts: row.attempts } : prev));
      setUpdates(n => n + 1);
    };
    source.onopen = () => setLive(true);
    source.addEventListener("draft", apply as EventListener);
    source.addEventListener("reset", (event: Event) => {
      // Failed attempt (G5): the dispatcher cleared the draft and will retry.
      setDraft("");
      setTtft(null);
      apply(event as MessageEvent);
    });
    source.addEventListener("final", (event: Event) => {
      apply(event as MessageEvent);
      source.close(); // otherwise EventSource reconnects after the server closes
      setLive(false);
      void load(); // category · intent · conf_pct · upstream for the final state
    });
    source.onerror = () => {
      if (source.readyState === EventSource.CLOSED) setLive(false);
    };
    return () => source.close();
  }, [id, load]);

  if (error) return <div className="error">{error} · <Link href="/results">กลับหน้าผล</Link></div>;
  const status = item?.status ?? "";

  return (
    <div data-testid="item-detail" data-id={id} data-status={status}>
      <p><Link href="/results">← กลับหน้าผล</Link></p>
      <h1>รายการ #{id} {item && <StatusBadge status={item.status} />}</h1>
      <div className="card">
        <h2>คำตอบร่าง {live && PENDING.has(status) && <span className="muted">(กำลังสตรีม…)</span>}</h2>
        <pre className="draft" data-testid="reply-draft" data-ttft-ms={ttft ?? undefined}
          data-status={status} data-updates={updates} data-length={[...draft].length}>{draft}</pre>
        <p className="muted">
          เวลาถึงคำแรก (TTFT): {ttft ? `${ttft} ms` : "—"} · คำตอบร่างให้เจ้าหน้าที่คัดลอกไปตอบเอง
        </p>
      </div>
      {item && (
        <div className="card">
          <dl className="meta">
            <dt>ข้อความลูกค้า</dt><dd data-testid="detail-message">{item.message}</dd>
            <dt>ทีม</dt><dd>{item.unit_id}</dd>
            <dt>ลำดับในชุด</dt><dd>{item.line_no}{item.urgent ? " · ด่วน" : ""}</dd>
            <dt>หมวด</dt><dd data-testid="detail-category">{item.category ?? "—"}</dd>
            <dt>เจตนา</dt><dd data-testid="detail-intent">{item.intent ?? "—"}</dd>
            <dt>ความมั่นใจ</dt><dd data-testid="detail-conf">{item.conf_pct ?? "—"}</dd>
            <dt>สถานะ</dt><dd><StatusBadge status={item.status} /></dd>
            <dt>ป้ายเดิมของระบบ</dt><dd>{item.original_status ?? "—"}</dd>
            <dt>ครั้งที่ส่ง</dt><dd>{item.attempts}</dd>
            <dt>seq</dt><dd>{item.seq ?? "—"}</dd>
            <dt>upstream</dt><dd>{item.upstream ?? "—"}</dd>
            <dt>request id</dt><dd>{item.request_id ?? "—"}</dd>
          </dl>
        </div>
      )}
    </div>
  );
}
