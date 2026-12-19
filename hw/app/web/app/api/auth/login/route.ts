import type { NextRequest } from "next/server";
import { auth, body, cookieName, currentUser, forbidden, invalid, json } from "../../_shared";

// Middleware cannot read the Node process's in-memory sessions directly.
export function GET(req: NextRequest) {
  const user = currentUser(req);
  return user ? json({ user }) : forbidden();
}

export async function POST(req: NextRequest) {
  const { username, password } = await body(req);
  if (typeof username !== "string" || typeof password !== "string") return invalid();
  const session = await auth.login(username.trim(), password);
  if (!session) return json({ error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" }, 403);

  const previous = req.cookies.get(cookieName)?.value;
  if (previous) auth.logout(previous);
  const response = json({ user: session.user });
  response.cookies.set(cookieName, session.token, {
    httpOnly: true, sameSite: "lax", path: "/", expires: new Date(session.expires),
    secure: req.nextUrl.protocol === "https:",
  });
  return response;
}
