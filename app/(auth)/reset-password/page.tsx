import { AuthShell } from "@/components/auth/auth-shell";
import { TokenScreen } from "@/components/auth/token-screen";
export const metadata = { title: "Reset password | Label Anaya" };
export default function Page() {
  return <AuthShell title="Reset your password" description="Choose a new password. Reset links expire after 15 minutes and can be used once."><TokenScreen action="reset-password" /></AuthShell>;
}
