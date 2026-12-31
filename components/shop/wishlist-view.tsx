"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchWishlist, toggleWishlist, useWishlist } from "@/lib/wishlist";
import type { SavedProduct } from "@/lib/wishlist-api";
import type { Product } from "@/lib/products";
import { getProductImageUrl } from "@/lib/cart/domain";
import { ProductCard } from "./product-card";
import { WishlistActions } from "./wishlist-actions";

function fromSaved(item: SavedProduct): Product {
  return {
    id: item.productId, name: item.name, slug: item.slug, categoryName: "", categorySlug: "",
    ...(item.discountPercentage && item.originalPricePaise && item.originalPricePaise > item.sellingPricePaise
      ? { originalPrice: item.originalPricePaise / 100, discountPercentage: item.discountPercentage } : {}),
    price: item.sellingPricePaise / 100, availability: item.availability,
    originalPrice: item.originalPricePaise && Number.isSafeInteger(item.originalPricePaise)
      && item.originalPricePaise > item.sellingPricePaise ? item.originalPricePaise / 100 : undefined,
    available: ["in_stock", "made_to_order"].includes(item.availability),
    image: getProductImageUrl(item.imageUrl) || "/images/product-placeholder.svg",
    sizes: item.variants.map(v => ({
      variantId: v.id, size: v.size, maxQuantity: v.stockQuantity ?? undefined,
      enabled: ["in_stock", "made_to_order"].includes(item.availability) && (v.stockQuantity === null ? item.availability === "made_to_order" : v.stockQuantity > 0),
    })),
  };
}

export function WishlistCount() {
  const { ready, ids } = useWishlist();
  return <p className="wishlist-count" aria-live="polite">{ready ? ids.size + (ids.size === 1 ? " saved item" : " saved items") : "Loading"}</p>;
}

export function WishlistView() {
  const { owner, ids, items, ready, error } = useWishlist();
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
    <h2 className="text-2xl text-olive sm:text-3xl">Your wishlist is empty</h2>
    <p className="mt-3 text-muted">Save your favourite styles here and revisit them anytime.</p>
    <Link href="/shop" className="mt-7 inline-flex min-h-12 items-center rounded-md bg-olive px-6 text-white">Explore Collection</Link>
  </div>;
  const catalog = new Map((products || []).map(p => [p.id, p]));
  const saved = needsCatalog ? Array.from(ids).reverse().map(id => ({ id, product: catalog.get(id) }))
    : items.filter(item => ids.has(item.productId)).map(item => ({ id: item.productId, product: fromSaved(item) }));
  return <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4 sm:gap-y-12">
      {saved.map(({ id, product }) => <li className="min-w-0" key={id}>{product ? <ProductCard product={product}><WishlistActions product={product} /></ProductCard> :
        <div className="rounded-xl bg-peach p-4">Product no longer available.
          <button className="block py-3 underline" onClick={() => void toggleWishlist(id)}>Remove from wishlist</button>
        </div>}</li>)}
  </ul>;
}
