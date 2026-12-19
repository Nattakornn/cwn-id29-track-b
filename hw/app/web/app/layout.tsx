import type { Metadata } from "next";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { BuildStamp } from "@/components/BuildStamp";

// build-stamp reads env and server time per request.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "SupportTriage",
  description: "จัดหมวดข้อความลูกค้าและร่างคำตอบ",
  icons: { icon: "/logo.png" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <body>
        <Nav />
        <main>{children}</main>
        <BuildStamp />
      </body>
    </html>
  );
}
