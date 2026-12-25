import { SessionGuard } from "@/components/auth/session-guard";
import { OrdersList } from "@/components/shop/order-history";
export const metadata = { title: "My Orders | Label Anaya" };
export default function Page() { return <main id="main-content" className="mx-auto max-w-4xl px-4 py-8 sm:px-6"><SessionGuard><OrdersList /></SessionGuard></main>; }
