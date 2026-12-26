import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata = { title: "Verify email | Label Anaya" };

export default function Page() {
  return <AuthShell variant="split" title="Verify your email" description="Sign in and request a six-digit OTP from your profile.">
    <Link className="auth-text-link" href="/account/profile">Go to profile</Link>
  </AuthShell>;
}
