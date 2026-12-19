import { cookies } from "next/headers";
import { auth, cookieName } from "@/app/api/_shared";

// Server components read the same in-process session store as the API routes.
export async function pageUser() {
  const token = (await cookies()).get(cookieName)?.value;
  return auth.session(token);
}

export function homeFor(role: string | undefined): string {
  if (role === "staff") return "/submit";
  if (role === "reviewer") return "/results";
  if (role === "admin") return "/telemetry";
  return "/login";
}
