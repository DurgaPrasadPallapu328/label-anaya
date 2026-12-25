import { AuthShell } from "@/components/auth/auth-shell";
import { TokenScreen } from "@/components/auth/token-screen";
export const metadata = { title: "Verify email | Label Anaya" };
export default function Page() {
  return <AuthShell variant="split" title="Verify your email" description="Confirm your email using the button below. Verification links expire after 24 hours."><TokenScreen action="verify-email" /></AuthShell>;
}
