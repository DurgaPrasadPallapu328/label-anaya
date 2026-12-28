"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { cartActions, useCart } from "@/lib/cart/store";
import { MAX_CART_LINES, formatCartMoney, getCartQuantityLimit, getProductKey } from "@/lib/cart/domain";
import { preparePurchase } from "@/lib/product-purchase";
import { productIsUnavailable, type Product } from "@/lib/products";
import { notifyWishlist, setWishlistSaved, toggleWishlist, useWishlist } from "@/lib/wishlist";

export function WishlistActions({ product }: { product: Product }) {
  const { busy, ready, owner } = useWishlist();
  const cart = useCart();
  const dialog = useRef<HTMLDialogElement>(null);
  const [size, setSize] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const unavailable = productIsUnavailable(product);
  const sizes = product.sizes ?? [];

  async function share() {
    const url = new URL("/products/" + product.slug, window.location.origin).href;
    setLink("");
    if (navigator.share) {
      try {
        await navigator.share({ title: product.name, url });
        return;
      } catch (cause) {
        if (cause instanceof Error && cause.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      notifyWishlist("Product link copied");
    } catch {
      setLink(url);
    }
  }

  async function add() {
    if (adding || unavailable || busy || !ready) return;
    setError("");
    setAdding(true);
    try {
      const item = preparePurchase(product, size, 1);
      const existing = cart.items.find(line => getProductKey(line.product) === getProductKey(item));
      if (!existing && cart.items.length >= MAX_CART_LINES) throw new Error("Your shopping bag is full.");
      if ((existing?.quantity ?? 0) >= getCartQuantityLimit(item)) throw new Error("You already have the maximum quantity in your bag.");
      if ((cart.accountId ?? "guest") !== owner) throw new Error("Please wait for your bag to load.");
      await cartActions.addToCart(item, 1);
      const updated = cartActions.getSnapshot();
      const added = updated.items.find(line => getProductKey(line.product) === getProductKey(item));
      if (updated.accountId !== cart.accountId || !added || added.quantity <= (existing?.quantity ?? 0)) {
        throw new Error("Unable to confirm the addition. Please check your bag.");
      }
      dialog.current?.close();
      if (!updated.persistent || !(await setWishlistSaved(product.id, false, owner))) {
        notifyWishlist("Added to your bag. The item is still in your wishlist.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add this item. Please try again.");
    } finally {
      setAdding(false);
    }
  }

  return <>
    <button type="button" aria-label={`Remove ${product.name} from wishlist`} disabled={!ready || busy || adding}
      onClick={() => void toggleWishlist(product.id)}
      className="group absolute top-1 right-1 grid size-11 place-items-center disabled:opacity-50">
      <span className="grid size-8 place-items-center rounded-full bg-white/90 text-foreground shadow-sm group-hover:bg-cream">
        <Icon name="close" className="size-4" />
      </span>
    </button>
    <div className="wishlist-tools mt-auto flex gap-2 text-olive">
      <button type="button" disabled={unavailable || adding || busy || !ready} aria-haspopup={sizes.length ? "dialog" : undefined}
        className="flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-md border border-olive/60 px-1 transition-colors enabled:hover:bg-olive enabled:hover:text-white disabled:opacity-60"
        onClick={() => {
          if (!sizes.length) return void add();
          setError("");
          setSize("");
          dialog.current?.showModal();
        }}>
        {!unavailable && <Icon name="bag" className="hidden size-4 min-[400px]:block" />}
        {unavailable ? "Sold out" : adding ? "Adding..." : "Add to Bag"}
      </button>
      <button type="button" aria-label={`Share ${product.name}`} title="Share product" onClick={share}
        className="grid size-11 shrink-0 place-items-center rounded-md border border-olive/25 hover:bg-peach">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/>
          <path d="M8.6 10.5 15.4 6.5M8.6 13.5l6.8 4"/>
        </svg>
      </button>
    </div>
    {link && <label className="text-sm">Copy product link<input readOnly value={link} onFocus={event => event.target.select()} className="w-full rounded border p-2" /></label>}
    {!sizes.length && error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    {!!sizes.length && <dialog ref={dialog} aria-label="Choose size" onCancel={event => { if (adding) event.preventDefault(); }}
      className="wishlist-picker">
      <div className="flex items-start gap-4 border-b border-olive/15 pb-5">
        <Image src={product.image} alt="" width={80} height={100} className="h-25 w-20 shrink-0 rounded-md object-cover object-top" />
        <div className="min-w-0 flex-1 self-center">
          <h3 className="text-xl leading-tight break-words text-olive">{product.name}</h3>
          <p className="mt-2 font-sans text-sm font-medium">{formatCartMoney(Math.round(product.price * 100))}</p>
        </div>
        <button type="button" aria-label="Close size selector" disabled={adding} onClick={() => dialog.current?.close()} className="-mt-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-peach"><Icon name="close" className="size-5" /></button>
      </div>
      <fieldset className="my-6 flex flex-wrap gap-2" disabled={adding}>
        <legend className="mb-3 font-sans text-sm font-medium">Select size</legend>
        {sizes.map(option => <button type="button" key={option.size} disabled={!option.enabled || option.maxQuantity === 0}
          aria-pressed={size === option.size} onClick={() => { setSize(option.size); setError(""); }}
          className="min-h-11 min-w-11 rounded-md border border-olive/40 px-3 disabled:line-through disabled:opacity-40 aria-pressed:bg-olive aria-pressed:text-white">{option.size}</button>)}
      </fieldset>
      {error && <p role="alert" className="mb-3 text-red-800">{error}</p>}
      <button type="button" disabled={!size || adding || unavailable || busy || !ready} onClick={add} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-olive font-sans text-sm font-medium text-white disabled:bg-pale-olive disabled:text-olive"><Icon name="bag" className="size-5" />{adding ? "Adding..." : size ? "Add to Bag" : "Select a size"}</button>
    </dialog>}
  </>;
}
