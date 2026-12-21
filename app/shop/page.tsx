import { Breadcrumbs } from "@/components/shop/breadcrumbs";
import { CatalogGrid } from "@/components/shop/catalog-grid";

export default function ShopPage() {
  return (
    <>
      <h1 className="shop-all-heading sr-only">Shop All</h1>
      <Breadcrumbs current="Shop All" className="mb-5 sm:mb-7" />
      <CatalogGrid />
    </>
  );
}
