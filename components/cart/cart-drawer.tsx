"use client";
import { DiscountLabel } from "@/components/shop/discount-label";
import { StockMessage } from "@/components/shop/stock-message";
import { DeliveryEstimate } from "@/components/shop/delivery-estimate";

import { bagPath } from "@/lib/checkout/buy-now";
import { getWhatsAppUrl } from "@/lib/whatsapp";
import Link from "next/link";
import { Suspense, useEffect, useId, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { openCartDrawer, takeGuestSelection } from "@/lib/cart/drawer";
import { cartActions, useCart } from "@/lib/cart/store";
import { formatCartMoney, getCartQuantityLimit, getCartItemCount, getCartSubtotal, getProductKey, type CartLine } from "@/lib/cart/domain";
import { Icon } from "@/components/ui/icon";
import { CartProductImage } from "./cart-product-image";
import { CartRemovalDialog } from "./cart-removal-dialog";
import "./cart-drawer.css";
import { useSession } from "@/components/auth/session-provider";
import { navigateWithBrandLoader } from "@/components/ui/navigation-brand-loader";

const styles = {
  "drawer": "cart-drawer-panel",
  "content": "cart-drawer-content",
  "header": "cart-drawer-header",
  "products": "cart-drawer-products",
  "item": "cart-drawer-item",
  "details": "cart-drawer-details",
  "size": "cart-drawer-size",
  "note": "cart-drawer-note",
  "price": "cart-drawer-price",
  "actions": "cart-drawer-actions",
  "quantity": "cart-drawer-quantity",
  "footer": "cart-drawer-footer",
  "total": "cart-drawer-total",
  "primary": "cart-drawer-primary",
  "empty": "cart-drawer-empty"
};

function QuantityPicker({ item, disabled }: { item: CartLine; disabled: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const { name, size, availability } = item.product;
  const limit = Math.min(getCartQuantityLimit(item.product), availability?.stockQuantity ?? Infinity);
  const description = size ? name + ", size " + size : name;
  const [showBulk, setShowBulk] = useState(false);
  const optionCount = showBulk ? limit : Math.min(5, limit);
  const bulkId = useId();
  const stock = availability?.stockQuantity ?? limit;
  const stockLabel = `${stock} ${stock === 1 ? "piece" : "pieces"}`;
  const whatsapp = getWhatsAppUrl(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER,
    `Hi Label Anaya! I'd like to order more than ${stockLabel} of ${description}. Could you confirm availability?`);

  function open() {
    setShowBulk(item.quantity > 5);
    dialog.current?.showModal();
    requestAnimationFrame(() => {
      dialog.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    });
  }

  return <>
    <button type="button" className={styles.quantity} disabled={disabled || !limit}
      aria-haspopup="dialog" aria-label={`Quantity for ${description}: ${item.quantity}`} onClick={open}>
      Qty: {item.quantity} <Icon name="chevron" />
    </button>
    <dialog ref={dialog} className="bag-qty-dialog" aria-labelledby={title}
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="bag-qty-body">
        <div className="bag-qty-heading">
          <h3 id={title}>Select quantity</h3>
          <button type="button" className="icon-button" aria-label="Close quantity picker"
            onClick={() => dialog.current?.close()}><Icon name="close" /></button>
        </div>
        <p>{description}</p>
        <div className="bag-qty-options" style={{ gridTemplateColumns: showBulk
          ? `repeat(${Math.max(1, Math.min(6, limit))}, minmax(0, 44px))`
          : `repeat(${Math.max(1, optionCount)}, minmax(0, 44px)) 54px` }}>
          {Array.from({ length: optionCount }, (_, i) => i + 1).map(number =>
            <button key={number} type="button" disabled={disabled} aria-pressed={item.quantity === number}
              onClick={() => {
                dialog.current?.close();
                if (number !== item.quantity) void cartActions.setQuantity(item.id, number).catch(() => {});
              }}>{number}</button>
          )}
          {!showBulk && limit > 0 && <button type="button" className="bag-qty-more" aria-controls={bulkId}
            aria-label={limit > 5 ? "More quantities and contact options" : "More ordering options"}
            onClick={() => {
              setShowBulk(true);
              requestAnimationFrame(() => dialog.current?.querySelector<HTMLElement>(
                ".bag-qty-options button:nth-child(6), .bag-qty-bulk a"
              )?.focus());
            }}>More</button>}
        </div>
        <div id={bulkId} hidden={!showBulk} className="bag-qty-bulk">
          Ordering more than {stockLabel}?
          <div className="mt-2 flex gap-2">
            {whatsapp && <a href={whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp ↗</a>}
            <a href="https://www.instagram.com/styledbyanaya._/" target="_blank" rel="noopener noreferrer">Instagram ↗</a>
          </div>
        </div>
      </div>
    </dialog>
  </>;
}

function selectable(item: CartLine) {
  return getCartQuantityLimit(item.product) > 0;
}

function ResumeBag({ restore }: { restore: (keys: string[]) => void }) {
  const search = useSearchParams();
  useEffect(() => {
    const page = new URL(window.location.href);
    if (search.get("resumeBag") !== "1" || page.searchParams.get("resumeBag") !== "1") return;
    const resumeSelection = page.searchParams.get("restoreSelection") === "1";
    page.searchParams.delete("restoreSelection");
    page.searchParams.delete("resumeBag");
    window.history.replaceState(null, "", page.href);
    openCartDrawer(document.querySelector<HTMLElement>("[data-cart-flight-target]"));
    if (resumeSelection) {
      const keys = takeGuestSelection();
      if (keys.length) restore(keys);
    }
  }, [search, restore]);
  return null;
}

export function CartDrawer() {
  const { items, hydrated, persistent, itemCount, pending, savingQuantity, error, accountId } = useCart();
  const controlsBusy = pending && !savingQuantity;
  const { user, status } = useSession();
  const panel = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const productList = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const removeTrigger = useRef<HTMLButtonElement | null>(null);
  const [pendingRemoval, setPendingRemoval] = useState<string | null>(null);
  const titleId = useId();
  const count = itemCount;
  const [choice, setChoice] = useState<{ owner: string | null; keys: string[] } | null>(null);
  const eligible = items.filter(selectable);
  const selected = choice?.owner === accountId
    ? eligible.filter(item => choice.keys.includes(getProductKey(item.product)))
    : eligible;
  const needsAdjustment = selected.some(item => item.needsAttention || item.quantity > getCartQuantityLimit(item.product));
  const selectedCount = getCartItemCount(selected);
  const subtotal = getCartSubtotal(selected);
  const selectedKeys = selected.map(item => getProductKey(item.product));
  const allSelected = eligible.length > 0 && selected.length === eligible.length;

  function choose(keys: string[]) {
    setChoice({ owner: accountId, keys });
  }

  useEffect(() => {
    const open = (event: Event) => {
      const target = (event as CustomEvent<unknown>).detail;
      if (panel.current?.open) return;
      setChoice(null);
      opener.current = target instanceof HTMLElement ? target : null;
      panel.current?.showModal();
      cartActions.refreshStock();
      if (productList.current) productList.current.scrollTop = 0;
      closeButton.current?.focus({ preventScroll: true });
    };
    window.addEventListener("label-anaya:open-cart", open);
    return () => window.removeEventListener("label-anaya:open-cart", open);
  }, []);

  function dismissRemoval() {
    setPendingRemoval(null);
    requestAnimationFrame(() => {
      (removeTrigger.current?.isConnected ? removeTrigger.current : closeButton.current)?.focus({ preventScroll: true });
      removeTrigger.current = null;
    });
  }

  return <>
    {hydrated && !pending && (user ? accountId === user.id : status !== "loading") && (
      <Suspense fallback={null}><ResumeBag restore={choose} /></Suspense>
    )}
    <dialog ref={panel} className={styles.drawer} aria-labelledby={titleId} onClick={(event) => { if (event.target === event.currentTarget) panel.current?.close(); }} onClose={() => {
      cartActions.flushQuantities();
      // A queued close event can arrive after the drawer has already reopened.
      if (panel.current?.open) return;
      if (opener.current?.isConnected) opener.current.focus({ preventScroll: true });
      opener.current = null;
    }}>
      <div className={styles.content}>
        <header className={styles.header}><h2 id={titleId}>Your Bag <span>({count} {count === 1 ? "Item" : "Items"})</span></h2><button ref={closeButton} type="button" className="icon-button" aria-label="Close shopping bag" onClick={() => panel.current?.close()}><Icon name="close" /></button></header>
        {!!items.length && <div className="cart-drawer-selection">
          <label><input type="checkbox" checked={allSelected} disabled={!eligible.length || controlsBusy}
            ref={node => { if (node) node.indeterminate = !!selected.length && !allSelected; }}
            onChange={event => event.target.checked ? setChoice(null) : choose([])} />
            Select all
          </label>
          <span aria-live="polite">{selected.length} of {items.length} selected</span>
        </div>}
        <div ref={productList} className={styles.products}>
          {!hydrated ? <p role="status">Loading your bag…</p> : !items.length ? <div className={styles.empty}><Icon name="bag" /><h3>Your bag is empty</h3><p>Explore our collection and find something you love.</p><Link href="/#category-heading" className={styles.primary} onClick={() => panel.current?.close()}>Continue Shopping</Link></div> : <ul aria-label="Items in your bag">{items.map((item) => {
            const limit = getCartQuantityLimit(item.product);
            const { slug, size, name } = item.product;
            const stock = item.product.availability?.stockQuantity;
            const unavailable = limit === 0;
            const key = getProductKey(item.product);
            const href = slug ? `/products/${encodeURIComponent(slug)}${size && !unavailable ? `?bagSize=${encodeURIComponent(size)}` : ""}` : null;
            const image = <>
              <CartProductImage imageUrl={item.product.imageUrl} name={name} />
              {unavailable && <span className="cart-drawer-unavailable">OUT OF STOCK</span>}
            </>;
            const closeBag = () => panel.current?.close();
            return <li key={item.id} className={styles.item} data-unavailable={unavailable || undefined}>
              <label className="cart-drawer-select-item">
                <input type="checkbox" checked={selectedKeys.includes(key)} disabled={controlsBusy || !selectable(item)}
                  aria-label={`Select ${name}${size ? ", size " + size : ""}`}
                  onChange={event => choose(event.target.checked ? [...selectedKeys, key] : selectedKeys.filter(value => value !== key))} />
              </label>
              {href ? <Link className="cart-drawer-photo" href={href} onClick={closeBag}
                aria-label={unavailable ? `${name}${size ? ", size " + size : ""}, out of stock. View product` : name}>{image}</Link>
                : <div className="cart-drawer-photo">{image}</div>}
              <div className={styles.details}>
                <h3>{href ? <Link href={href} onClick={closeBag}>{name}</Link> : name}</h3>
                {size && <p className={styles.size}>{unavailable ? `Size ${size} is out of stock` : `Size: ${size}`}</p>}
                <p className={styles.price}>{formatCartMoney(item.product.unitPriceMinor)}</p>
                <DiscountLabel original={item.product.originalPricePaise} percentage={item.product.discountPercentage} unit={item.product.unitPriceMinor} />
                {unavailable ? (href && size && <Link className="cart-drawer-sizes-link" href={href} onClick={closeBag}>Check other sizes</Link>) :
                  item.quantity > limit ? <p className={styles.size}>Only {limit} available. Reduce quantity to continue.</p> :
                  <StockMessage stock={stock} />}
                {!unavailable && item.adjustedFrom && <p role="status" className="text-sm text-amber-900">
                  Quantity updated from {item.adjustedFrom} to {item.quantity} due to limited stock.
                </p>}
                <div className={styles.actions}><QuantityPicker item={item} disabled={controlsBusy} /><button type="button" className="icon-button" aria-label={`Remove ${item.product.name}, size ${item.product.size ?? "one size"}`} onClick={(event) => { removeTrigger.current = event.currentTarget; setPendingRemoval(item.id); }}><Icon name="trash" /></button></div>
              </div>
            </li>;
          })}</ul>}
          {!persistent && <p role="status" className={styles.note}>Your bag is available in this tab. Reloading may clear it.</p>}
          {error && <p role="alert" className={styles.note}>{error}{" "}
            <button type="button" disabled={pending} className="underline" onClick={() =>
              void cartActions.mergeGuestCart().then(() => cartActions.fetchCart()).catch(() => {})}>Try again</button>
          </p>}
        </div>
        {!!items.length && <footer className={styles.footer} aria-labelledby={`${titleId}-summary`}>
          <h3 id={`${titleId}-summary`} className="cart-drawer-summary-heading">Order Summary</h3>
          <dl className="cart-drawer-summary-lines">
            <div><dt>Subtotal ({selectedCount} {selectedCount === 1 ? "Item" : "Items"})</dt><dd>{formatCartMoney(subtotal)}</dd></div>
            <div><dt>Shipping</dt><dd className={styles.note}>At checkout</dd></div>
            <div className={styles.total}><dt>Estimated Total</dt><dd><strong>{formatCartMoney(subtotal)}</strong></dd></div>
          </dl>
          <DeliveryEstimate />
          <button type="button" disabled={pending || !selected.length || needsAdjustment || status === "loading" || (!!user && accountId !== user.id)} onClick={() => {
            panel.current?.close();
            navigateWithBrandLoader(user ? bagPath(selected.map(item => item.id)) : "/login");
          }} className={styles.primary} aria-describedby={`${titleId}-checkout`}><Icon name="bag" />Proceed to Checkout</button>
          <p id={`${titleId}-checkout`} className={styles.note}>{savingQuantity ? "Saving quantity..." : needsAdjustment ? "Reduce the quantity or uncheck the affected item to continue." : selected.length ? "Only selected items will be checked out." : "Select an available item to continue."}</p>
        </footer>}
      </div>
    </dialog>
    <CartRemovalDialog item={items.find((item) => item.id === pendingRemoval) ?? null} onConfirm={(id) => { void cartActions.removeFromCart(id).catch(() => {}); }} onDismiss={dismissRemoval} />
  </>;
}
