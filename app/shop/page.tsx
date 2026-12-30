import { Suspense } from "react";
import type { Metadata } from "next";
import { CatalogGrid } from "@/components/shop/catalog-grid";

export const metadata: Metadata = { title: "Shop All | Label Anaya" };

export default function ShopPage() {
  return (
    <>
      <h1 className="shop-all-heading sr-only">Shop All</h1>
      <Suspense fallback={<p role="status" className="py-6 text-center">Loading products...</p>}>
        <CatalogGrid />
      </Suspense>
    </>
  );
}
