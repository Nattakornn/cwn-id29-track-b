import { redirect } from "next/navigation";
import { canAccess } from "@/lib/access";
import { pageUser } from "@/lib/session";
import { ResultsTable } from "./ResultsTable";

export const dynamic = "force-dynamic";

// /results: every visible item on one page (no paging), newest first, polled every 2 s.
// Statuses come from the server (lib/rules.ts via the Dispatcher); nothing is computed here.
export default async function ResultsPage() {
  const user = await pageUser();
  if (!user || !canAccess(user, "results", user.unit_id ?? undefined)) redirect("/login");
  const canOverride = canAccess(user, "override");
  return (
    <div>
      <h1>ผลการจัดหมวด{user.unit_id ? ` · ทีม ${user.unit_id}` : " · ทุกทีม"}</h1>
      <ResultsTable canOverride={canOverride} />
    </div>
  );
}
