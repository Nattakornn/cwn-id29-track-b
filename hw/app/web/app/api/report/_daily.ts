import type { NextRequest } from "next/server";
import { bangkokDate, dailyReport, type ReportItem } from "@/lib/report";
import { authorized, forbidden, invalid, pool } from "../_shared";

export async function loadReport(req: NextRequest) {
  if (!authorized(req, "report")) return forbidden();
  const date = req.nextUrl.searchParams.get("date") ?? bangkokDate();
  const instant = new Date(date + "T00:00:00+07:00");
  if (!/^[0-9]{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(+instant) ||
      date.startsWith("0000") || bangkokDate(instant) !== date) return invalid();
  const [units, items] = await Promise.all([
    pool.query<{ id: string }>("SELECT id FROM units ORDER BY id"),
    pool.query<ReportItem>(
      `SELECT unit_id, received_at, status FROM items
       WHERE received_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Bangkok')
         AND received_at < (($1::date + 1)::timestamp AT TIME ZONE 'Asia/Bangkok')`, [date],
    ),
  ]);
  return { date, rows: dailyReport(date, units.rows.map(row => row.id), items.rows) };
}
