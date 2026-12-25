import { SessionGuard } from "@/components/auth/session-guard";
import { OrderDetail } from "@/components/shop/order-history";
import { Suspense } from "react";
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ placed?: string }> };
export const metadata = { title: "Order | Label Anaya" };
export default function Page({ params, searchParams }: Props) {
  return <main id="main-content" className="mx-auto max-w-4xl px-4 py-8 sm:px-6"><Suspense fallback={<p role="status">Loading order...</p>}><OrderRouteContent params={params} searchParams={searchParams} /></Suspense></main>;
}

async function OrderRouteContent({ params, searchParams }: Props) {
  const [{ id }, { placed }] = await Promise.all([params, searchParams]);
  return <SessionGuard><OrderDetail id={id} placed={placed === "1"} /></SessionGuard>;
}
