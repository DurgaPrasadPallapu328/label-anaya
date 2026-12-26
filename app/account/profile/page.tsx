import { AuthShell } from "@/components/auth/auth-shell";
import { ProfileForm } from "@/components/auth/profile-form";
import { SessionGuard } from "@/components/auth/session-guard";
export const metadata = { title: "Edit profile | Label Anaya" };
export default function Page() {
  return <AuthShell title="Edit your details" description="Update your name and phone number. Email can be changed until it is verified."><SessionGuard><ProfileForm /></SessionGuard></AuthShell>;
}
