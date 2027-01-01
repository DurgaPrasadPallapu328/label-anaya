import type { Product } from "@/lib/products";
import { ProductCard } from "./product-card";

export function ProductGrid({ products, showShare }: { products: readonly Product[]; showShare?: boolean }) {
  if (products.length === 0) {
    return <p className="rounded-xl bg-peach px-6 py-16 text-center text-xl text-muted">No products in this collection yet. Please check back soon.</p>;
  }
  return (
    <ul aria-label="Products" className="product-grid grid grid-cols-2 md:grid-cols-3 lg:pb-12">
      {products.map((product) => <li key={product.id}><ProductCard product={product} showShare={showShare} /></li>)}
    </ul>
  );
}
