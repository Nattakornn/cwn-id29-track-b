import { TelemetryView } from "./TelemetryView";

export const dynamic = "force-dynamic";

// Access is checked by middleware.ts (admin only).
export default function TelemetryPage() {
  return (
    <div>
      <h1>สถานะระบบ</h1>
      <TelemetryView />
    </div>
  );
}
