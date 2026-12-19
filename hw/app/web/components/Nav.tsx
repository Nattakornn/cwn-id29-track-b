"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type User = { username: string; role: "staff" | "reviewer" | "admin"; unit_id: string | null };

// Links follow lib/access.ts; the server still enforces every permission.
const LINKS: { href: string; label: string; roles: User["role"][] }[] = [
  { href: "/submit", label: "ส่งงาน", roles: ["staff"] },
  { href: "/results", label: "ผลการจัดหมวด", roles: ["staff", "reviewer"] },
  { href: "/report", label: "รายงานรายวัน", roles: ["reviewer"] },
  { href: "/telemetry", label: "สถานะระบบ", roles: ["admin"] },
];

export function Nav() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/auth/login", { cache: "no-store" })
      .then(r => (r.ok ? r.json() : null))
      .then(data => { if (live) setUser(data?.user ?? null); })
      .catch(() => { if (live) setUser(null); });
    return () => { live = false; };
  }, [pathname]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
    router.replace("/login");
  }

  return (
    <header className="topbar">
      <Link href="/" className="brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="SupportTriage" width={36} height={36} />
        <span>SupportTriage</span>
      </Link>
      <nav>
        {user && LINKS.filter(link => link.roles.includes(user.role)).map(link => (
          <Link key={link.href} href={link.href}
            className={pathname.startsWith(link.href) ? "active" : undefined}>{link.label}</Link>
        ))}
      </nav>
      <div className="who">
        {user ? (
          <>
            <span data-testid="current-user" data-role={user.role}>
              {user.username}{user.unit_id ? ` · ${user.unit_id}` : ""}
            </span>
            <button type="button" className="link" data-testid="logout" onClick={logout}>ออกจากระบบ</button>
          </>
        ) : pathname !== "/login" ? <Link href="/login">เข้าสู่ระบบ</Link> : null}
      </div>
    </header>
  );
}
