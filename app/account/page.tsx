import { AuthShell } from "@/components/auth/auth-shell";
import { AccountDetails } from "@/components/auth/account-details";
import { SessionGuard } from "@/components/auth/session-guard";
export const metadata = { title: "My Account | Label Anaya" };
export default function Page() {
  return <AuthShell title="My Account"><SessionGuard><AccountDetails /></SessionGuard></AuthShell>;
}
