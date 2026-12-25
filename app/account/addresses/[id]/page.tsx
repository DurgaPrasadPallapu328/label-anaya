// Keep the current page revealed while this route resolves its dynamic id.
export const instant = false;
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { AddressForm } from "@/components/auth/address-form";
import { SessionGuard } from "@/components/auth/session-guard";
export const metadata = { title: "Edit address | Label Anaya" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AuthShell title="Edit delivery address" description="Update this delivery address. The delivery phone can differ from your profile phone."><SessionGuard><Suspense fallback={<p role="status" className="auth-notice">Loading this address…</p>}><AddressForm id={id} /></Suspense></SessionGuard></AuthShell>;
}
