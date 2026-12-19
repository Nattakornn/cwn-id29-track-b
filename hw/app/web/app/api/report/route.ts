import type { NextRequest } from "next/server";
import { json } from "../_shared";
import { loadReport } from "./_daily";

export async function GET(req: NextRequest) {
  const report = await loadReport(req);
  return report instanceof Response ? report : json(report);
}
