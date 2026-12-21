import { getProducts } from "@/api/products";
import type { Metadata } from "next";

import { Breadcrumbs } from "@/components/shop/breadcrumbs";
import { WishlistView } from "@/components/shop/wishlist-view";

export const metadata: Metadata = { title: "Wishlist | Label Anaya" };

export default async function WishlistPage() {
  const result = await getProducts();
  return (
    <>


      <main id="main-content" className="mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 sm:py-6">
        <h1 className="sr-only">Your Wishlist</h1>
        <Breadcrumbs current="Wishlist" className="mb-4 sm:mb-5" />
        {result.success ? <WishlistView products={result.data} /> : <p role="alert">{result.message}</p>}
      </main>
    </>
  );
}
