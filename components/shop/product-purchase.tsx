"use client";
import { StockMessage } from "@/components/shop/stock-message";

import { Suspense, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSizeGuide } from "./size-guide";
import { Icon } from "@/components/ui/icon";
import { buyNowPath } from "@/lib/checkout/buy-now";
import { holdCartBadge } from "@/lib/cart/badge";
import { useCartFlight } from "@/components/cart/use-cart-flight";
import { navigateWithBrandLoader } from "@/components/ui/navigation-brand-loader";
import { productIsUnavailable, type Product } from "@/lib/products";
import { preparePurchase } from "@/lib/product-purchase";
import { cartActions, useCart } from "@/lib/cart/store";
import { MAX_CART_LINES, MAX_CART_QUANTITY, getProductKey, getCartQuantityLimit } from "@/lib/cart/domain";
import { useSession } from "@/components/auth/session-provider";

function BagSizeSelection({ product }: { product: Product }) {
  const router = useRouter();
  useEffect(() => {
    function refresh() {
      if (document.visibilityState === "visible") router.refresh();
    }
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [router]);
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

function QuantityControl({ disabled, limit }: { disabled: boolean; limit: number }) {
  const id = useId();
  const [value, setValue] = useState<number | "">(1);
  if (value && value > (disabled ? 1 : limit)) setValue(disabled ? 1 : limit);
  const quantity = disabled ? 1 : Math.min(limit, value || 1);

  return <div>
    <label htmlFor={id} className="mb-2 block text-lg">Quantity</label>
    <div className="inline-flex items-center rounded-md border border-olive/40">
      <button type="button" aria-label="Decrease quantity" disabled={disabled || quantity <= 1}
        onClick={() => setValue(quantity - 1)} className="min-h-12 min-w-12 text-xl disabled:opacity-40">&minus;</button>
      <input id={id} name="quantity" type="number" inputMode="numeric" min="1" max={limit} step="1"
        disabled={disabled} value={value === "" && !disabled ? "" : quantity}
        onChange={({ currentTarget }) => {
          const next = currentTarget.valueAsNumber;
          setValue(Number.isFinite(next) ? Math.max(1, Math.min(limit, Math.trunc(next))) : "");
        }}
        onBlur={() => setValue(quantity)}
        className="min-h-12 w-16 bg-cream text-center text-lg disabled:opacity-50" />
      <button type="button" aria-label="Increase quantity" disabled={disabled || quantity >= limit}
        onClick={() => setValue(quantity + 1)} className="min-h-12 min-w-12 text-xl disabled:opacity-40">+</button>
    </div>
  </div>;
}

export function ProductPurchase({ product }: { product: Product }) {
  const id = useId();
  const { user } = useSession();
  const flyToCart = useCartFlight();
  const cart = useCart();
  const { size, setSize, openGuide } = useSizeGuide();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [adding, setAdding] = useState(false);
  const lock = useRef(false);
  const [previousSize, setPreviousSize] = useState(size);
  if (size !== previousSize) {
    setPreviousSize(size);
    setError("");
  }
  const option = product.sizes?.find(option => option.size === size);
  const stock = option?.maxQuantity;
  const soldOut = productIsUnavailable(product);
  const needsSize = !!product.sizes?.length && (!option?.enabled || stock === 0);
  const limit = Math.min(MAX_CART_QUANTITY, stock ?? MAX_CART_QUANTITY);

  async function purchase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setNotice("");
    if (soldOut || lock.current) return;
    // React clears currentTarget once the submit handler returns its promise.
    // Keep the DOM targets before the cart request so delivery still animates.
    const form = event.currentTarget;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const source = form.closest("main")?.querySelector<HTMLImageElement>('[data-cart-flight-source="true"]')
      ?? form.closest("article")?.querySelector<HTMLImageElement>("img") ?? null;
    lock.current = true;
    let releaseBadge: (() => void) | undefined;
    try {
      const quantity = Number(new FormData(form).get("quantity") || 1);
      const selected = preparePurchase(product, size, quantity);
      if (submitter?.getAttribute("value") === "buy-now") {
        navigateWithBrandLoader(buyNowPath(selected, quantity, !!user));
      } else {
        const existing = cart.items.find((line) => getProductKey(line.product) === getProductKey(selected));
        if (!existing && cart.items.length >= MAX_CART_LINES) throw new Error("Your shopping bag is full.");
        if ((existing?.quantity ?? 0) + quantity > getCartQuantityLimit(selected)) throw new Error("This quantity would exceed the limit for this size in your bag.");
        setAdding(true);
        releaseBadge = holdCartBadge(cart.itemCount);
        await cartActions.addToCart(selected, quantity);
        setNotice("Added to Bag \u2713");
        flyToCart(source, submitter, releaseBadge);
      }
    } catch (cause) { releaseBadge?.(); setError(cause instanceof Error && cause.name !== "SecurityError" && cause.name !== "QuotaExceededError" ? cause.message : "Unable to save your selection. Enable browser storage and try again."); }
    finally { lock.current = false; setAdding(false); }
  }

  return <form onSubmit={purchase} noValidate className="mt-6 space-y-5" aria-describedby={`${id}-status`}>
    <Suspense fallback={null}><BagSizeSelection product={product} /></Suspense>
    {!!product.sizes?.length && <fieldset><legend className="w-full"><span className="mb-2 flex items-center justify-between text-lg">Size<button type="button" aria-haspopup="dialog" onClick={openGuide} disabled={soldOut} className="disabled:opacity-50 inline-flex min-h-11 items-center gap-2 text-base text-olive underline underline-offset-4"><Icon name="tape" className="size-5" />Size Chart</button></span></legend><div className="flex flex-wrap gap-3">{product.sizes.map((option) => { const unavailable = soldOut || !option.enabled || option.maxQuantity === 0; return <label key={option.size} className={`flex min-h-12 min-w-12 items-center justify-center rounded-md border px-3 ${size === option.size ? "border-olive bg-olive text-white" : "border-olive/40"} ${unavailable ? "size-option-unavailable" : "cursor-pointer"}`}><input type="radio" name="size" value={option.size} checked={size === option.size} disabled={unavailable} aria-label={unavailable ? `${option.size}, out of stock` : option.size} onChange={() => setSize(option.size)} className="mr-2 accent-olive" />{option.size}</label>; })}</div></fieldset>}
    {soldOut ? <p role="status" className="text-sm text-red-700">Out of stock</p> : needsSize ? <p role="status" className="text-sm text-muted">Please select a size to choose quantity.</p> :
      <StockMessage stock={stock} size={size} />}
    <QuantityControl key={size} disabled={soldOut || needsSize} limit={limit} />
    <div className="grid grid-cols-2 gap-3"><button type="submit" value="cart" disabled={soldOut || adding} className="min-h-12 whitespace-nowrap rounded-md bg-olive px-2 py-3 text-white enabled:hover:bg-olive-dark disabled:opacity-50">{adding ? "Adding…" : "Add to Cart"}</button><button type="submit" value="buy-now" disabled={soldOut || adding} className="min-h-12 whitespace-nowrap rounded-md bg-[#6a4738] px-2 py-3 text-white enabled:hover:bg-[#523629] disabled:opacity-50">Buy Now</button></div>
    <div id={`${id}-status`}><p role="alert" className="text-red-800">{error}</p><p role="status" className="text-olive">{notice}</p>{!cart.persistent && <p role="status" className="text-muted">Your bag is available for this visit only because browser storage is unavailable.</p>}</div>
    <p className="text-sm text-muted">Adding to your bag does not reserve stock.</p>
  </form>;
}
