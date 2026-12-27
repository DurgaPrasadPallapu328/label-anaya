"use client";

import { Suspense, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { useSizeGuide } from "./size-guide";
import { Icon } from "@/components/ui/icon";
import { safeReturnTo } from "@/lib/auth/validation";
import { holdCartBadge } from "@/lib/cart/badge";
import { useCartFlight } from "@/components/cart/use-cart-flight";
import { navigateWithBrandLoader } from "@/components/ui/navigation-brand-loader";
import type { Product } from "@/lib/products";
import { preparePurchase } from "@/lib/product-purchase";
import { cartActions, useCart } from "@/lib/cart/store";
import { MAX_CART_LINES, MAX_CART_QUANTITY, getProductKey, getCartQuantityLimit } from "@/lib/cart/domain";
import { buildCheckoutRequest } from "@/lib/cart/checkout";
import { useSession } from "@/components/auth/session-provider";

function BagSizeSelection({ product }: { product: Product }) {
  const search = useSearchParams();
  const { setSize } = useSizeGuide();
  useEffect(() => {
    const page = new URL(window.location.href);
    const size = search.get("bagSize");
    if (!size || page.searchParams.get("bagSize") !== size || page.pathname !== `/products/${encodeURIComponent(product.slug)}`) return;
    page.searchParams.delete("bagSize");
    window.history.replaceState(null, "", page.href);
    if (product.sizes?.some(option => option.size === size && option.enabled && option.maxQuantity !== 0)) {
      setSize(size);
    }
  }, [product, search, setSize]);
  return null;
}

export function ProductPurchase({ product }: { product: Product }) {
  const id = useId();
  const { user } = useSession();
  const flyToCart = useCartFlight();
  const cart = useCart();
  const { size, setSize, openGuide } = useSizeGuide();
  const [quantity, setQuantity] = useState("1");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const limit = Math.min(MAX_CART_QUANTITY, product.sizes?.find((option) => option.size === size)?.maxQuantity ?? MAX_CART_QUANTITY);

  useEffect(() => {
    if (!user) return;
    const page = new URL(window.location.href);
    const count = page.searchParams.get("buyQuantity");
    if (count === null) return;
    const selectedSize = page.searchParams.get("buySize") ?? "";
    page.searchParams.delete("buyQuantity");
    page.searchParams.delete("buySize");
    window.history.replaceState(null, "", page.href);
    queueMicrotask(() => {
      try {
        preparePurchase(product, selectedSize, Number(count));
        setSize(selectedSize);
        setQuantity(String(Number(count)));
      } catch {
        setNotice("Please check your size and quantity again.");
      }
    });
  }, [product, setSize, user]);

  async function purchase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setNotice("");
    if (lock.current) return;
    // React clears currentTarget once the submit handler returns its promise.
    // Keep the DOM targets before the cart request so delivery still animates.
    const form = event.currentTarget;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const source = form.closest("main")?.querySelector<HTMLImageElement>('[data-cart-flight-source="true"]')
      ?? form.closest("article")?.querySelector<HTMLImageElement>("img") ?? null;
    lock.current = true; setBusy(true);
    let releaseBadge: (() => void) | undefined;
    try {
      const selected = preparePurchase(product, size, Number(quantity));
      if (submitter?.getAttribute("value") === "buy-now") {
        const lines = [{ id: getProductKey(selected), product: selected, quantity: Number(quantity) }];
        buildCheckoutRequest(lines);
        if (!user) {
          const page = new URL(window.location.href);
          page.searchParams.delete("resumeBag");
          page.searchParams.set("buySize", size);
          page.searchParams.set("buyQuantity", quantity);
          const returnTo = safeReturnTo(page.pathname + page.search + page.hash);
          navigateWithBrandLoader("/login?returnTo=" + encodeURIComponent(returnTo));
          return;
        }
        await cartActions.addToCart(selected, Number(quantity));
        navigateWithBrandLoader("/checkout");
      } else {
        const existing = cart.items.find((line) => getProductKey(line.product) === getProductKey(selected));
        if (!existing && cart.items.length >= MAX_CART_LINES) throw new Error("Your shopping bag is full.");
        if ((existing?.quantity ?? 0) + Number(quantity) > getCartQuantityLimit(selected)) throw new Error("This quantity would exceed the limit for this size in your bag.");
        releaseBadge = holdCartBadge(cart.itemCount);
        await cartActions.addToCart(selected, Number(quantity));
        setNotice("Added to Bag \u2713");
        flyToCart(source, submitter, releaseBadge);
      }
    } catch (cause) { releaseBadge?.(); setError(cause instanceof Error && cause.name !== "SecurityError" && cause.name !== "QuotaExceededError" ? cause.message : "Unable to save your selection. Enable browser storage and try again."); }
    finally { lock.current = false; setBusy(false); }
  }

  if (product.available === false || product.sizes?.length && !product.sizes.some(option => option.enabled)) return <p role="status">Currently unavailable</p>;

  return <form onSubmit={purchase} noValidate className="mt-6 space-y-5" aria-describedby={`${id}-status`}>
    <Suspense fallback={null}><BagSizeSelection product={product} /></Suspense>
    {!!product.sizes?.length && <fieldset><legend className="w-full"><span className="mb-2 flex items-center justify-between text-lg">Size<button type="button" aria-haspopup="dialog" onClick={openGuide} className="inline-flex min-h-11 items-center gap-2 text-base text-olive underline underline-offset-4"><Icon name="tape" className="size-5" />Size Chart</button></span></legend><div className="flex flex-wrap gap-3">{product.sizes.map((option) => { const unavailable = !option.enabled || option.maxQuantity === 0; return <label key={option.size} className={`flex min-h-12 min-w-12 items-center justify-center rounded-md border px-3 ${size === option.size ? "border-olive bg-olive text-white" : "border-olive/40"} ${unavailable ? "size-option-unavailable" : "cursor-pointer"}`}><input type="radio" name="size" value={option.size} checked={size === option.size} disabled={unavailable} aria-label={unavailable ? `${option.size}, out of stock` : option.size} onChange={() => setSize(option.size)} className="mr-2 accent-olive" />{option.size}</label>; })}</div></fieldset>}
    <div><label htmlFor={`${id}-quantity`} className="mb-2 block text-lg">Quantity</label><div className="inline-flex items-center rounded-md border border-olive/40"><button type="button" aria-label="Decrease quantity" disabled={Number(quantity) <= 1 || !Number.isFinite(Number(quantity))} onClick={() => setQuantity(String(Math.max(1, Number(quantity) - 1)))} className="min-h-12 min-w-12 text-xl disabled:opacity-40">−</button><input id={`${id}-quantity`} name="quantity" type="number" min="1" max={limit} step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} className="min-h-12 w-16 bg-cream text-center text-lg" /><button type="button" aria-label="Increase quantity" disabled={Number(quantity) >= limit || !Number.isFinite(Number(quantity))} onClick={() => setQuantity(String(Math.min(limit, Math.max(1, Number(quantity) + 1))))} className="min-h-12 min-w-12 text-xl disabled:opacity-40">+</button></div></div>
    <div className="grid grid-cols-2 gap-3"><button type="submit" value="cart" disabled={busy} className="min-h-12 whitespace-nowrap rounded-md bg-olive px-2 py-3 text-white hover:bg-olive-dark disabled:opacity-50">{busy ? "Adding…" : "Add to Cart"}</button><button type="submit" value="buy-now" disabled={busy} className="min-h-12 whitespace-nowrap rounded-md bg-[#6a4738] px-2 py-3 text-white hover:bg-[#523629] disabled:opacity-50">Buy Now</button></div>
    <div id={`${id}-status`}><p role="alert" className="text-red-800">{error}</p><p role="status" className="text-olive">{notice}</p>{!cart.persistent && <p role="status" className="text-muted">Your bag is available for this visit only because browser storage is unavailable.</p>}</div>
    <p className="text-sm text-muted">Adding to your bag does not reserve stock.</p>
  </form>;
}
