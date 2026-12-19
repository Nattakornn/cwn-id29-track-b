"use client";
import { useCallback, useEffect, useState } from "react";
import { toLogin } from "@/components/api";

// Rows come from GET /api/report (lib/report.ts): ok_rate and color are server values.
type Row = {
  date: string; unit: string; total: number; ok: number; warn: number; alert: number;
  invalid: number; error: number; ok_rate: string; color: "red" | "none";
};

export function ReportView({ today }: { today: string }) {
  const [date, setDate] = useState(today);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async (day: string) => {
    if (!day) return;
    const response = await fetch(`/api/report?date=${encodeURIComponent(day)}`, { cache: "no-store" });
    if (response.status === 401 || response.status === 403) return toLogin();
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { setError(data.error || "โหลดรายงานไม่สำเร็จ"); setRows([]); return; }
    setError("");
    setRows(data.rows ?? []);
  }, []);

  useEffect(() => {
    void load(date);
    const timer = setInterval(() => load(date), 2000);
    return () => clearInterval(timer);
  }, [date, load]);

  return (
    <>
      <div className="card row" style={{ marginTop: 0 }}>
        <label htmlFor="report-date" style={{ margin: 0 }}>วันที่ (เวลา Asia/Bangkok)</label>
        <input id="report-date" type="date" data-testid="report-date" value={date}
          style={{ width: "auto" }} onChange={e => setDate(e.target.value)} />
        <a className="btn" data-testid="report-export-csv" download={`report-${date}.csv`}
          href={`/api/report/csv?date=${encodeURIComponent(date)}`}>ส่งออก CSV</a>
      </div>
      {error && <div className="error">{error}</div>}
      <table data-testid="report-table">
        <thead>
          <tr>
            <th>ทีม</th><th className="num">ทั้งหมด</th><th className="num">OK</th><th className="num">WARN</th>
            <th className="num">ALERT</th><th className="num">INVALID</th><th className="num">ERROR</th>
            <th className="num">อัตราปกติ (%)</th>
          </tr>
        </thead>
        <tbody>
          {rows?.map(row => (
            <tr key={row.unit} data-testid="report-row" data-date={row.date} data-unit={row.unit}
              data-ok-rate={row.ok_rate} data-alert={row.color === "red" ? "red" : "none"}
              data-total={row.total} data-n-ok={row.ok} data-n-warn={row.warn} data-n-alert={row.alert}
              data-n-invalid={row.invalid} data-n-error={row.error}>
              <td>{row.unit}</td>
              <td className="num">{row.total}</td>
              <td className="num">{row.ok}</td>
              <td className="num">{row.warn}</td>
              <td className="num">{row.alert}</td>
              <td className="num">{row.invalid}</td>
              <td className="num">{row.error}</td>
              <td className="num">{row.ok_rate}{row.color === "red" ? " · ต่ำกว่าเกณฑ์" : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">อัตราปกติ = OK ÷ (OK + WARN + ALERT) ไม่นับ INVALID และ ERROR · ต่ำกว่า 60.0 แสดงเป็นสีแดง</p>
    </>
  );
}
