"use client";

import { useEffect, useId, useRef, useState } from "react";
import { setWishlistSaved, useWishlist } from "@/lib/wishlist";
import { cartActions } from "@/lib/cart/store";
import { formatCartMoney, type CartLine } from "@/lib/cart/domain";
import { Icon } from "@/components/ui/icon";
import { CartProductImage } from "./cart-product-image";
import { prepareWishlistFeedback } from "@/components/shop/wishlist-feedback";

interface CartRemovalDialogProps {
  item: CartLine | null;
  onConfirm: (id: string) => void;
  onDismiss: () => void;
}

export function CartRemovalDialog({ item, onConfirm, onDismiss }: CartRemovalDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const remove = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const { owner, ready, busy } = useWishlist();
  const [moving, setMoving] = useState(false);
  const [error, setError] = useState("");

  async function moveToWishlist(event: React.MouseEvent<HTMLButtonElement>) {
    if (!item || moving) return;
    setMoving(true);
    setError("");
    try {
      const sameOwner = () => (cartActions.getSnapshot().accountId ?? "guest") === owner;
      if (!sameOwner() || !await setWishlistSaved(item.product.productId, true, owner, prepareWishlistFeedback(event.currentTarget))) {
        setError("Could not save to your wishlist. Your bag was left unchanged.");
        return;
      }
      if (!sameOwner()) return;
      await cartActions.removeFromCart(item.id);
      dialog.current?.close("moved");
    } catch {
      setError("Saved to your wishlist. Could not remove from your bag. Please try again.");
    } finally {
      setMoving(false);
    }
  }

  useEffect(() => {
    const panel = dialog.current;
    if (!panel) return;
    if (item && !panel.open) {
      panel.showModal();
      cancel.current?.focus({ preventScroll: true });
    } else if (!item && panel.open) {
      panel.close("cancel");
    }
  }, [item]);

  return (
    <dialog
      ref={dialog}
      className="cart-removal-dialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onClose={() => { setError(""); onDismiss(); }}
      onCancel={event => { if (moving) event.preventDefault(); }}
      onClick={(event) => {
        if (!moving && event.target === event.currentTarget) dialog.current?.close("cancel");
      }}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        if (event.shiftKey && document.activeElement === cancel.current) {
          event.preventDefault();
          remove.current?.focus();
        } else if (!event.shiftKey && document.activeElement === remove.current) {
          event.preventDefault();
          cancel.current?.focus();
        }
      }}
    >
      <div className="cart-removal-content">
        <div className="cart-removal-preview">
          {item && <CartProductImage imageUrl={item.product.imageUrl} name="" />}
          <div id={descriptionId} className="min-w-0 self-center">
            <p className="break-words text-xl leading-tight text-olive">{item?.product.name}</p>
            <p className="mt-2 flex flex-wrap gap-x-3 font-sans text-sm text-muted">
              {item?.product.size && <span>Size {item.product.size}</span>}
              <span>Qty {item?.quantity}</span>
            </p>
            {item && <p className="mt-1 font-sans text-sm font-semibold">{formatCartMoney(item.lineTotalPaise ?? item.product.unitPriceMinor * item.quantity)}</p>}
          </div>
          <button ref={cancel} type="button" disabled={moving} className="cart-removal-cancel" aria-label="Cancel" title="Cancel" onClick={() => dialog.current?.close("cancel")}>
            <Icon name="close" className="size-5" />
          </button>
        </div>
        <h2 id={titleId} className="mt-5 text-2xl">Remove from bag?</h2>
        <p className="mt-1 font-sans text-sm text-muted">Move it to your wishlist to save it for later.</p>
        {error && <p role="alert" className="mt-3 text-red-800">{error}</p>}
        <div className="cart-removal-actions">
          <button type="button" className="cart-removal-move" disabled={!item || !ready || busy || moving}
            onClick={moveToWishlist}><Icon name="heart" className="size-5" />{moving ? "Moving..." : "Move to Wishlist"}</button>
          <button
            ref={remove}
            type="button"
            className="cart-removal-confirm"
            disabled={!item || moving}
            onClick={() => {
              if (!item) return;
              dialog.current?.close("remove");
              onConfirm(item.id);
            }}
          ><Icon name="trash" className="size-5" />Remove</button>
        </div>
      </div>
    </dialog>
  );
}
