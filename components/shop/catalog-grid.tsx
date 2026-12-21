import { getProducts } from "@/api/products";
import { ProductGrid } from "./product-grid";

export async function CatalogGrid({ category }: { category?: string }) {
  const result = await getProducts();
  if (!result.success) {
    return <p role="alert" className="py-6 text-center">{result.message}</p>;
  }
  const products = category
    ? result.data.filter(product => product.categorySlug === category)
    : result.data;
  return <ProductGrid products={products} />;
}
