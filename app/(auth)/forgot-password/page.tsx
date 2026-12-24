import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForm } from "@/components/auth/auth-form";
export const metadata = { title: "Forgot password | Label Anaya" };
export default function Page() {
  return <AuthShell title="Forgot your password?" description="Enter your email address to request a password reset link."><AuthForm action="forgot-password" /></AuthShell>;
}
