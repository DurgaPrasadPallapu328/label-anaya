"use client";

import type { ReactNode } from "react";
import { openCartDrawer } from "@/lib/cart/drawer";
import { Icon } from "@/components/ui/icon";
import { useCart } from "@/lib/cart/store";
import { useCartBadge } from "@/lib/cart/badge";

export function CartDrawerButton({ children, className }: { children: ReactNode; className: string }) {
  // Form extensions can add fdprocessedid before React hydrates these buttons.
  return (
    <button suppressHydrationWarning type="button" aria-haspopup="dialog" className={className} onClick={(event) => openCartDrawer(event.currentTarget)}>
      {children}
    </button>
  );
}

export function CartBagLink() {
  const { itemCount } = useCart();
  const count = useCartBadge(itemCount);
  return (
    <button suppressHydrationWarning data-cart-flight-target type="button" aria-haspopup="dialog" onClick={(event) => openCartDrawer(event.currentTarget)} className="icon-button relative" aria-label={`Shopping bag, ${count} ${count === 1 ? "item" : "items"}`}>
      <Icon name="bag" />
      {count > 0 && (
        <span data-cart-badge className="cart-count absolute flex items-center justify-center bg-olive text-white" aria-hidden="true">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </button>
  );
}
