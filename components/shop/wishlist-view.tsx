"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { clearWishlist, fetchWishlist, toggleWishlist, useWishlist } from "@/lib/wishlist";
import type { SavedProduct } from "@/lib/wishlist-api";
import type { Product } from "@/lib/products";
import { getProductImageUrl } from "@/lib/cart/domain";
import { ProductCard } from "./product-card";

function fromSaved(item: SavedProduct): Product {
  return {
    id: item.productId, name: item.name, slug: item.slug, categoryName: "", categorySlug: "",
    price: item.sellingPricePaise / 100, availability: item.availability,
    available: ["in_stock", "made_to_order"].includes(item.availability),
    image: getProductImageUrl(item.imageUrl) || "/images/product-placeholder.svg",
    sizes: item.variants.map(v => ({
      variantId: v.id, size: v.size, maxQuantity: v.stockQuantity ?? undefined,
      enabled: ["in_stock", "made_to_order"].includes(item.availability) && (v.stockQuantity === null ? item.availability === "made_to_order" : v.stockQuantity > 0),
    })),
  };
}

export function WishlistView() {
  const { owner, ids, items, ready, busy, error } = useWishlist();
  const [products, setProducts] = useState<Product[]>();
  const [failed, setFailed] = useState(false);
  const [reload, retry] = useState(0);
  const needsCatalog = owner === "guest" && ids.size > 0;
  useEffect(() => {
    if (owner && owner !== "guest") void fetchWishlist();
  }, [owner]);
  useEffect(() => {
    if (!needsCatalog) return;
    const controller = new AbortController();
    fetch("/api/products", { cache: "no-store", signal: controller.signal })
      .then(response => response.json()).then(data => {
        if (!data.success) throw new Error();
        if (!controller.signal.aborted) { setProducts(data.data); setFailed(false); }
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [needsCatalog, reload]);
  if (needsCatalog && failed) return <p role="alert">Unable to load products. <button className="underline" onClick={() => retry(n => n + 1)}>Try again</button></p>;
  if (!ready && error) return <p role="alert">Unable to load your wishlist. <button onClick={() => void fetchWishlist()}>Retry</button></p>;
  if (!ready || (needsCatalog && !products)) return <div role="status" aria-label="Loading wishlist" className="product-grid grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
    {[1,2,3,4].map(i => <div key={i} className="aspect-[2/3] bg-cream motion-safe:animate-pulse" />)}
  </div>;
  if (!ids.size) return <div className="wishlist-empty rounded-xl bg-peach px-5 text-center">
    <h2 className="text-2xl text-[#6a2438] sm:text-3xl">Your wishlist is empty</h2>
    <p className="mt-3 text-muted">Save your favourite styles here and revisit them anytime.</p>
    <Link href="/shop" className="mt-7 inline-flex min-h-12 items-center rounded-md bg-olive px-6 text-white">Explore Collection</Link>
  </div>;
  const catalog = new Map((products || []).map(p => [p.id, p]));
  const saved = needsCatalog ? Array.from(ids).reverse().map(id => ({ id, product: catalog.get(id) }))
    : items.filter(item => ids.has(item.productId)).map(item => ({ id: item.productId, product: fromSaved(item) }));
  return <>
    <div className="mb-5 flex flex-wrap items-center gap-x-5 text-olive">
      {/* <h2 className="mr-auto text-2xl">Wishlist ({ids.size})</h2> */}
      <Link className="py-3 underline" href="/shop">Continue Shopping</Link>
      {/* <button disabled={busy} className="hidden py-3 underline lg:inline" onClick={() => { if (window.confirm("Remove all products from your wishlist?")) void clearWishlist(); }}>Clear Wishlist</button> */}
    </div>
    <ul className="product-grid grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
      {saved.map(({ id, product }) => <li key={id}>{product ? <ProductCard product={product} /> :
        <div className="rounded-xl bg-peach p-4">Product no longer available.
          <button className="block py-3 underline" onClick={() => void toggleWishlist(id)}>Remove from wishlist</button>
        </div>}</li>)}
    </ul>
  </>;
}
