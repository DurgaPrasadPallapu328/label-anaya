import { AuthShell } from "@/components/auth/auth-shell";
import { AddressList } from "@/components/auth/address-list";
import { SessionGuard } from "@/components/auth/session-guard";
export const metadata = { title: "Delivery addresses | Label Anaya" };
export default function Page() {
  return <AuthShell title="Delivery addresses" description="Save the places you want orders delivered."><SessionGuard><AddressList /></SessionGuard></AuthShell>;
}
