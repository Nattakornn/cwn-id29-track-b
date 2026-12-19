"use client";
import { useEffect, useState } from "react";
import { toLogin } from "@/components/api";

// Numbers and addresses only: no customer text or reply drafts (NFR-07).
type Upstream = { upstream: string; count: number; state: "up" | "down" };

export function TelemetryView() {
  const [pending, setPending] = useState<number | null>(null);
  const [upstreams, setUpstreams] = useState<Upstream[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let busy = false;
    async function load() {
      if (busy) return;
      busy = true;
      try {
        const response = await fetch("/api/telemetry", { cache: "no-store" });
        if (response.status === 401 || response.status === 403) return toLogin();
        if (!response.ok) throw new Error();
        const data = await response.json();
        setPending(data.pending);
        setUpstreams(data.upstreams ?? []);
        setError("");
      } catch {
        setError("โหลดสถานะไม่สำเร็จ กำลังลองใหม่");
      } finally {
        busy = false;
      }
    }
    void load();
    const timer = setInterval(load, 2000);
    return () => clearInterval(timer);
  }, []);

  return (
    <>
      {error && <div className="error">{error}</div>}
      <div className="card">
        <div className="muted">งานปกติที่รอคิวและกำลังประมวลผล (P · เพดาน 200)</div>
        <div className="big" data-testid="telemetry-pending" data-pending={pending ?? ""}>{pending ?? "—"}</div>
      </div>
      <table data-testid="upstream-table">
        <thead>
          <tr><th>upstream</th><th>สถานะ</th><th className="num">คำตอบสำเร็จตั้งแต่ reset</th></tr>
        </thead>
        <tbody>
          {upstreams.map(row => (
            <tr key={row.upstream} data-testid="upstream-row" data-upstream={row.upstream}
              data-state={row.state} data-count={row.count}>
              <td>{row.upstream}</td>
              <td className={`state-${row.state}`}>{row.state === "up" ? "up · ทำงาน" : "down · ล่ม"}</td>
              <td className="num">{row.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
