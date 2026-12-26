import { SessionGuard } from "@/components/auth/session-guard";
import { OrderDetail } from "@/components/shop/order-history";
import { Suspense } from "react";
type Props = { params: Promise<{ id: string }> };
export const metadata = { title: "Order | Label Anaya" };
export default function Page({ params }: Props) {
  return <main id="main-content" className="mx-auto max-w-4xl px-4 py-8 sm:px-6"><Suspense fallback={<p role="status">Loading order...</p>}><OrderRouteContent params={params} /></Suspense></main>;
}

async function OrderRouteContent({ params }: Props) {
  const { id } = await params;
  return <SessionGuard><OrderDetail id={id} /></SessionGuard>;
}
