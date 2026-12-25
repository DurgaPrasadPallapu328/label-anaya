import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForm } from "@/components/auth/auth-form";
export const metadata = { title: "Create account | Label Anaya" };
export default function Page() {
  return <AuthShell variant="split" title="Create your account" description="Join the Anaya edit. A little style, made for you."><Suspense fallback={<p role="status">Loading registration…</p>}><AuthForm action="register" /></Suspense></AuthShell>;
}
