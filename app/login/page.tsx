import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForm } from "@/components/auth/auth-form";
export const metadata: Metadata = { title: "Sign in | Label Anaya", robots: { index: false, follow: false }, referrer: "no-referrer" };
export default function Page() {
  return <AuthShell variant="split" title="Welcome back" description="Sign in to your Label Anaya account."><Suspense fallback={<p role="status">Loading sign in…</p>}><AuthForm action="login" /></Suspense></AuthShell>;
}
