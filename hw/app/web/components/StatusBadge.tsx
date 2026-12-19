// Display only: the status itself is computed by the server (lib/rules.ts).
// Colours: OK green · WARN yellow · ALERT red · INVALID grey · ERROR purple.
export const STATUS_LABELS: Record<string, string> = {
  OK: "ปกติ", WARN: "เตือน", ALERT: "แจ้งเตือนด่วน", INVALID: "ใช้ไม่ได้", ERROR: "ผิดพลาด",
  QUEUED: "รอคิว", PROCESSING: "กำลังประมวลผล",
};

export function StatusBadge({ status }: { status: string | null | undefined }) {
  if (!status) return <span className="muted">—</span>;
  return (
    <span className={`badge badge-${status.toLowerCase()}`} data-badge={status} title={status}>
      {status} · {STATUS_LABELS[status] ?? status}
    </span>
  );
}
