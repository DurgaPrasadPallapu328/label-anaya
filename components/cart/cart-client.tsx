"use client";

import { cartActions, useCart } from "@/lib/cart/store";
import { useRef, useState } from "react";
import { useSession } from "@/components/auth/session-provider";
import { navigateWithBrandLoader } from "@/components/ui/navigation-brand-loader";
import { CartView } from "./cart-view";
import { CartRemovalDialog } from "./cart-removal-dialog";

export function CartClient() {
  const { items, hydrated, persistent, itemCount, subtotalPaise, pending, error } = useCart();
  const { user } = useSession();
  const [pendingRemoval, setPendingRemoval] = useState<string | null>(null);
  const removalTrigger = useRef<HTMLButtonElement | null>(null);

  function dismissRemoval() {
    setPendingRemoval(null);
    requestAnimationFrame(() => {
      const target = removalTrigger.current?.isConnected
        ? removalTrigger.current
        : document.querySelector<HTMLElement>(".cart-remove") ?? document.getElementById("cart-title");
      target?.focus({ preventScroll: true });
      removalTrigger.current = null;
    });
  }
  if (!hydrated) return <p className="cart-loading" role="status">Loading your cart…</p>;

  return (
    <>
      {!persistent && <p className="cart-storage-note" role="status">Your bag is available in this tab. Reloading may clear it.</p>}
      {error && <p role="alert" className="cart-availability">{error} <button type="button" className="underline" onClick={() => void cartActions.mergeGuestCart().then(() => cartActions.fetchCart()).catch(() => {})}>Try again</button></p>}
      <CartView
        items={items}
        itemCount={itemCount} subtotalPaise={subtotalPaise} pending={pending}
        onCheckout={() => navigateWithBrandLoader(!user ? "/login?returnTo=%2Fcheckout" : user.emailVerified ? "/checkout" : "/account")}
        checkoutMessage={user && !user.emailVerified ? "Verify your email in My Account before checkout." : undefined}
        onClear={() => { if (window.confirm("Clear your entire cart?")) void cartActions.clearCart().catch(() => {}); }}
        onQuantityChange={(id, quantity) => { void cartActions.updateQuantity(id, quantity).catch(() => {}); }}
        onRemove={(id, trigger) => {
          removalTrigger.current = trigger ?? null;
          setPendingRemoval(id);
        }}
      />
      <CartRemovalDialog
        item={items.find((item) => item.id === pendingRemoval) ?? null}
        onConfirm={(id) => { void cartActions.removeFromCart(id).catch(() => {}); }}
        onDismiss={dismissRemoval}
      />
      <p className="sr-only" role="status" aria-live="polite">
        {items.reduce((count, item) => count + item.quantity, 0)} items in your cart.
      </p>
    </>
  );
}
