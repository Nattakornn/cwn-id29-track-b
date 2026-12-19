import type { NextRequest } from "next/server";
import { reportCsv } from "@/lib/report";
import { loadReport } from "../_daily";

export async function GET(req: NextRequest) {
  const report = await loadReport(req);
  if (report instanceof Response) return report;
  return new Response(reportCsv(report.rows), { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="report-${report.date}.csv"`,
    "Cache-Control": "no-store",
  } });
}
