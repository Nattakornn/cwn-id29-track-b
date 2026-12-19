"use client";
import { useState, type FormEvent } from "react";

const HOME: Record<string, string> = { staff: "/submit", reviewer: "/results", admin: "/telemetry" };

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง");
        return;
      }
      window.location.assign(HOME[data.user?.role] ?? "/");
    } catch {
      setError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card narrow">
      <h1>เข้าสู่ระบบ SupportTriage</h1>
      <form onSubmit={submit}>
        <label htmlFor="username">ชื่อผู้ใช้</label>
        <input id="username" type="text" data-testid="login-username" autoComplete="username"
          value={username} onChange={e => setUsername(e.target.value)} required />
        <label htmlFor="password">รหัสผ่าน</label>
        <input id="password" type="password" data-testid="login-password" autoComplete="current-password"
          value={password} onChange={e => setPassword(e.target.value)} required />
        <div className="row">
          <button className="btn" type="submit" data-testid="login-submit" disabled={busy}>เข้าสู่ระบบ</button>
        </div>
        {error && <div className="error" role="alert" data-testid="login-error">{error}</div>}
      </form>
    </div>
  );
}
