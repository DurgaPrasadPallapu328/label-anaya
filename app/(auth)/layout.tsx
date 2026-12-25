import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<main id="main-content" className="auth-page auth-page-split"><p role="status">Loading your account…</p></main>}>{children}</Suspense>;
}
