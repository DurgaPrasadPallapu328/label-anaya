"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { clearWishlist, fetchWishlist, notifyWishlist, toggleWishlist, useWishlist } from "@/lib/wishlist";
import type { SavedProduct } from "@/lib/wishlist-api";
import { productIsUnavailable, type Product } from "@/lib/products";
import { preparePurchase } from "@/lib/product-purchase";
import { getCartQuantityLimit, getProductImageUrl, getProductKey, MAX_CART_LINES } from "@/lib/cart/domain";
import { cartActions, useCart } from "@/lib/cart/store";
import { holdCartBadge } from "@/lib/cart/badge";
import { useCartFlight } from "@/components/cart/use-cart-flight";
import { WishlistHeart } from "./wishlist-controls";
import { ProductPrice } from "./product-price";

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

function SavedCard({ product }: { product: Product }) {
  const [size, setSize] = useState("");
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState("");
  const image = useRef<HTMLImageElement>(null);
  const lock = useRef(false);
  const fly = useCartFlight();
  const cart = useCart();
  const wishlist = useWishlist();
  const sizes = product.sizes || [];
  const unavailable = productIsUnavailable(product);
  const available = !unavailable;
  const href = "/products/" + encodeURIComponent(product.slug);
  const media = (
      <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-cream">
        <Image ref={image} src={failed ? "/images/product-placeholder.svg" : product.image} unoptimized fill
          alt={product.name} onError={() => setFailed(true)} className={`object-contain ${unavailable ? "scale-105 blur-[2px] sm:blur-[3px]" : ""}`} />
        {unavailable && (
          <span className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/90 px-2 py-1 text-[10px] font-semibold tracking-wide text-[#6a2438] shadow-sm sm:px-3 sm:text-xs">
            Out of Stock
          </span>
        )}
      </div>
  );

  async function add(button: HTMLButtonElement) {
    if (lock.current || !available) return;
    if (sizes.length && !sizes.some(s => s.enabled && s.size === size)) {
      setMessage("Choose an available size.");
      return;
    }
    const selected = preparePurchase(product, size, 1);
    const existing = cart.items.find(line => getProductKey(line.product) === getProductKey(selected));
    if (!existing && cart.items.length >= MAX_CART_LINES) return setMessage("Your bag is full.");
    if (existing && existing.quantity >= Math.min(getCartQuantityLimit(selected), getCartQuantityLimit(existing.product))) {
      return setMessage("Your bag already contains the available quantity.");
    }
    lock.current = true;
    setAdding(true);
    setMessage("");
    const release = holdCartBadge(cart.itemCount);
    try {
      await cartActions.addToCart(selected, 1);
      if (!button.isConnected) return release();
      notifyWishlist("Added to bag");
      fly(image.current, button, release);
    } catch {
      release();
      setMessage("Could not add this item. Check stock and try again.");
      void fetchWishlist();
    } finally { lock.current = false; setAdding(false); }
  }
  return <article className="relative flex h-full flex-col rounded-xl bg-peach p-2 text-center sm:p-3" aria-label={unavailable ? `${product.name}, out of stock` : undefined}>
    {unavailable ? <div>
      {media}
      <h2 className="mt-4 break-words sm:text-lg">{product.name}</h2>
      <ProductPrice price={product.price} />
    </div> : <Link href={href} className="group">
      {media}
      <h2 className="mt-4 break-words group-hover:text-olive sm:text-lg">{product.name}</h2>
      <ProductPrice price={product.price} />
      <span className="text-sm text-muted underline">View details</span>
    </Link>}
    {!unavailable && <WishlistHeart id={product.id} name={product.name} className="absolute right-3 top-3" />}
    <p className="my-2 text-sm text-olive">{!available ? "Out of Stock" : product.availability === "made_to_order" ? "Made to order" : "In stock"}</p>
    {!!sizes.length && <fieldset disabled={adding || !available} className="mb-3">
      <legend className="sr-only">Size for {product.name}</legend>
      <div className="flex flex-wrap justify-center gap-1">{sizes.map(s => <button key={s.variantId} type="button"
        disabled={!s.enabled} aria-pressed={size === s.size} aria-label={s.enabled ? s.size : `${s.size}, out of stock`} onClick={() => { setSize(s.size); setMessage(""); }}
        className={`min-h-10 min-w-10 rounded-md border border-olive/40 px-1 aria-pressed:bg-olive aria-pressed:text-white ${s.enabled ? "" : "size-option-unavailable"}`}>{s.size}</button>)}</div>
    </fieldset>}
    {message && <p role="alert" className="text-sm text-red-800">{message}</p>}
    <button className="mt-auto min-h-12 rounded-md bg-olive text-white disabled:opacity-50"
      disabled={adding || !available || cart.pending || !cart.hydrated || (cart.accountId ?? "guest") !== wishlist.owner}
      onClick={event => void add(event.currentTarget)}>{adding ? "Adding…" : "Add to Cart"}</button>
    <button className="min-h-11 text-sm text-muted underline" disabled={adding || wishlist.busy}
      onClick={() => void toggleWishlist(product.id)}>Remove from wishlist</button>
  </article>;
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
  if (!ready || (needsCatalog && !products)) return <div role="status" aria-label="Loading wishlist" className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
    {[1,2,3,4].map(i => <div key={i} className="aspect-[3/5] rounded-xl bg-peach motion-safe:animate-pulse" />)}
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
      <h2 className="mr-auto text-2xl">Wishlist ({ids.size})</h2>
      <Link className="py-3 underline" href="/shop">Continue Shopping</Link>
      <button disabled={busy} className="py-3 underline" onClick={() => { if (window.confirm("Remove all products from your wishlist?")) void clearWishlist(); }}>Clear Wishlist</button>
    </div>
    <ul className="product-grid grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
      {saved.map(({ id, product }) => <li key={id}>{product ? <SavedCard product={product} /> :
        <div className="rounded-xl bg-peach p-4">Product no longer available.
          <button className="block py-3 underline" onClick={() => void toggleWishlist(id)}>Remove from wishlist</button>
        </div>}</li>)}
    </ul>
  </>;
}
