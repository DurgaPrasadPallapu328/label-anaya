import { SessionGuard } from "@/components/auth/session-guard";
import { MyReviews } from "@/components/shop/reviews";

export const metadata = { title: "My Reviews | Label Anaya" };

export default function Page() {
  return <main id="main-content" className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
    <SessionGuard><MyReviews/></SessionGuard>
  </main>;
}
