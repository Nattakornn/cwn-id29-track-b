import { NextRequest, NextResponse } from "next/server";
import { canAccess, type Action } from "@/lib/access";

export async function middleware(req: NextRequest) {
  const login = () => NextResponse.redirect(new URL("/login", req.url));
  const token = req.cookies.get("support_session");
  if (!token) return login();

  // Look up the session in the web process. Never forward the cookie to an
  // origin chosen by the incoming Host header.
  const base = "http://127.0.0.1:" + (process.env.PORT || req.nextUrl.port || "3430");
  const options = {
    headers: { cookie: "support_session=" + encodeURIComponent(token.value) },
    cache: "no-store" as const, redirect: "error" as const,
  };
  const [, section, id] = req.nextUrl.pathname.split("/");
  try {
    if (section === "results" && id) {
      if (!/^[1-9]\d*$/.test(id)) return login();
      const detail = await fetch(base + "/api/items/" + id, { ...options, method: "HEAD" });
      return detail.ok ? NextResponse.next() : login();
    }
    const response = await fetch(base + "/api/auth/login", options);
    if (!response.ok) return login();
    const { user } = await response.json();
    if (canAccess(user, section as Action, user.unit_id)) return NextResponse.next();
  } catch {
    return login();
  }
  return login();
}

export const config = { matcher: ["/submit/:path*", "/results/:path*", "/report/:path*", "/telemetry/:path*"] };
