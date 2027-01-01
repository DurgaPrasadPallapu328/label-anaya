import { getProducts } from "@/backend-api/products";
import { EmptyCollection } from "./empty-collection";
import { ProductGrid } from "./product-grid";

export async function CatalogGrid({ category, showShare }: { category?: { slug: string; name: string }; showShare?: boolean }) {
  const result = await getProducts();
  if (!result.success) {
    return <p role="alert" className="py-6 text-center">{result.message}</p>;
  }
  const products = category
    ? result.data.filter(product => product.categorySlug === category.slug)
    : result.data;
  if (category && !products.length) return <EmptyCollection name={category.name} />;
  return <ProductGrid products={products} showShare={showShare} />;
}
