import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tx Explainer — what did this transaction actually do?",
  description: "Paste a transaction hash and get a plain-English receipt: what moved, what you approved, what it cost.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="wrap">
          <div className="top">
            <Link href="/" style={{ color: "inherit" }}>🧾 Tx Explainer</Link>
            <nav><Link href="/preview">Before you sign</Link><Link href="/docs">API</Link></nav>
          </div>
          {children}
        </div>
      </body>
    </html>
  );
}
