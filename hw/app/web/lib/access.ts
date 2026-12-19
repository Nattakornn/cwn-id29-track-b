export type Role = "staff" | "reviewer" | "admin";
export type Principal = { role: Role; unit_id: string | null };
export type Action = "submit" | "results" | "override" | "report" | "telemetry";

// For results and submissions pass the target unit, including on detail/SSE requests.
export function canAccess(user: Principal | null, action: Action, unit?: string): boolean {
  switch (user?.role) {
    case "staff":
      return (action === "submit" || action === "results") && !!unit && unit === user.unit_id;
    case "reviewer":
      return action === "results" || action === "override" || action === "report";
    case "admin":
      return action === "telemetry";
    default:
      return false;
  }
}
