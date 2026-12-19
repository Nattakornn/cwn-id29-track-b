import { bangkokDate } from "@/lib/report";
import { ReportView } from "./ReportView";

export const dynamic = "force-dynamic";

// Access is checked by middleware.ts (reviewer only).
export default function ReportPage() {
  return (
    <div>
      <h1>รายงานรายวัน</h1>
      <ReportView today={bangkokDate()} />
    </div>
  );
}
