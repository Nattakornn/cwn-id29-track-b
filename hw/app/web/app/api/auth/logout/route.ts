import type { NextRequest } from "next/server";
import { auth, cookieName, json } from "../../_shared";

export function POST(req: NextRequest) {
  const token = req.cookies.get(cookieName)?.value;
  if (token) auth.logout(token);
  const response = json({ ok: true });
  response.cookies.delete(cookieName);
  return response;
}
