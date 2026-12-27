
import Link from "next/link";
import type { Metadata } from "next";

import { Breadcrumbs } from "@/components/shop/breadcrumbs";
import { WishlistView } from "@/components/shop/wishlist-view";

export const metadata: Metadata = { title: "Wishlist | Label Anaya" };

export default function WishlistPage() {
  return (
    <main id="main-content" className="mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 sm:py-6">
      <h1 className="sr-only">Your Wishlist</h1>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-2 text-sm sm:mb-5 sm:text-base">
        <Breadcrumbs current="Wishlist" className="max-sm:text-sm max-sm:[&_ol]:gap-2" />
        <Link className="inline-flex min-h-11 items-center text-olive underline underline-offset-2" href="/shop">Continue Shopping</Link>
      </div>
      <WishlistView />
    </main>
  );
}
