
import { Icon } from "@/components/ui/icon";
import Link from "next/link";
import "./wishlist.css";
import type { Metadata } from "next";

import { WishlistCount, WishlistView } from "@/components/shop/wishlist-view";

export const metadata: Metadata = { title: "Wishlist | Label Anaya" };

export default function WishlistPage() {
  return (
    <main id="main-content" className="wishlist-page mx-auto w-full max-w-7xl px-3 sm:px-6">
      <div className="wishlist-heading">
        <h1>My Wishlist</h1>
        <WishlistCount />
        <Link href="/shop">Continue shopping <Icon name="arrow" className="size-4" /></Link>
      </div>
      <WishlistView />
    </main>
  );
}
