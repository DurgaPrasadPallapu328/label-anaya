import { AuthShell } from "@/components/auth/auth-shell";
import { AddressForm } from "@/components/auth/address-form";
import { SessionGuard } from "@/components/auth/session-guard";
export const metadata = { title: "Add address | Label Anaya" };
export default function Page() {
  return <AuthShell title="Add a delivery address" description="Use a delivery phone for this address. It can differ from your profile phone."><SessionGuard><AddressForm /></SessionGuard></AuthShell>;
}
