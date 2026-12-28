import { Suspense } from "react";
import { CatalogGrid } from "@/components/shop/catalog-grid";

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
