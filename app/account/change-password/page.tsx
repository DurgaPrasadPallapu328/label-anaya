import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForm } from "@/components/auth/auth-form";
import { SessionGuard } from "@/components/auth/session-guard";
export const metadata = { title: "Change password | Label Anaya" };
export default function Page() {
  return <AuthShell title="Change your password" description="For your security, changing your password signs you out of all sessions."><SessionGuard><AuthForm action="change-password" /></SessionGuard></AuthShell>;
}
