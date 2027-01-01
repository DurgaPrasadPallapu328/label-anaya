"use client";
import { useSyncExternalStore } from "react";
import { AuthError, withCustomerAuthLock } from "@/lib/auth/client";
import { canTransfer, discardGuest } from "../guest-transfer";
import { takeGuestSelection } from "./drawer";
import { addCartItem, canMergeCartLine, getCartItemCount, getCartQuantityLimit, getCartSubtotal, parseCartLines, updateCartQuantity, type CartLine, type CartProduct } from "./domain";
import { cartService, type BackendCart } from "./service";
import { CART_STORAGE_KEY, decodeCartSnapshot, readStoredCart, writeStoredCart } from "./storage";
import type { Product } from "@/lib/products";
interface CartState { items: readonly CartLine[]; hydrated: boolean; persistent: boolean; itemCount: number; subtotalPaise: number; pending: boolean; savingQuantity?: boolean; error: string; accountId: string | null }
const serverState: CartState = { items: [], hydrated: false, persistent: true, itemCount: 0, subtotalPaise: 0, pending: false, error: "", accountId: null };
let state = serverState;
let account: string | null = null;
let epoch = 0;
let queue: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();
// Keep the last server response intact. A slow response for one line must
// never replace a newer quantity that the customer can already see.
type QuantityEdit = {
  quantity: number;
  timer?: ReturnType<typeof setTimeout>;
  save: () => void;
  done: Promise<void>;
};
const quantityDelayMs = 300;
const edits = new Map<string, QuantityEdit>();
let optimistic: CartState | undefined;

function emit() {
  optimistic = undefined;
  if (edits.size) {
    const items = state.items.map(item => {
      const edit = edits.get(item.id);
      if (!edit) return item;
      const quantity = edit.quantity;
      return { ...item, adjustedFrom: undefined, quantity, lineTotalPaise: item.product.unitPriceMinor * quantity,
        needsAttention: quantity > getCartQuantityLimit(item.product) };
    });
    optimistic = { ...state, items, itemCount: getCartItemCount(items), subtotalPaise: getCartSubtotal(items),
      pending: true, savingQuantity: !state.pending };
  }
  listeners.forEach(listener => listener());
}
function guestState(items: readonly CartLine[], persistent: boolean): CartState { return { items, hydrated: true, persistent, itemCount: getCartItemCount(items), subtotalPaise: getCartSubtotal(items), pending: false, error: "", accountId: null }; }
function getSnapshot() { if (typeof window === "undefined") return serverState; if (!state.hydrated && account === null) { const stored = readStoredCart(); state = guestState(stored.items, stored.persistent); } return optimistic ?? state; }
function onStorage(event: StorageEvent) { if (account || event.key !== CART_STORAGE_KEY && event.key !== null) return; state = guestState(decodeCartSnapshot(event.newValue), true); emit(); }
function subscribe(listener: () => void) { listeners.add(listener); if (listeners.size === 1) window.addEventListener("storage", onStorage); return () => { listeners.delete(listener); if (!listeners.size) window.removeEventListener("storage", onStorage); }; }
function saveGuest(items: readonly CartLine[]) { if (account) return; state = guestState(items, writeStoredCart(items)); emit(); }
let catalog: Product[] = [];
let catalogRequest = 0;
async function refreshCatalog() {
  const request = ++catalogRequest;
  try {
    const response = await fetch("/api/products", { cache: "no-store" });
    const payload = await response.json();
    if (request !== catalogRequest || !response.ok || !payload.success || !Array.isArray(payload.data)) return;
    catalog = payload.data as Product[];
    if (account) {
      state = { ...state, items: state.items.map(line => ({ ...line, product: { ...line.product, slug: catalog.find(product => product.id === line.product.productId)?.slug } })) }; emit();
    } else {
      const items = getSnapshot().items.map(line => {
        const product = catalog.find(value => value.id === line.product.productId);
        const variant = product?.sizes?.find(value => value.variantId === line.product.variantId);
        return { ...line, product: { ...line.product, ...(product ? { name: product.name, slug: product.slug, imageUrl: product.image, originalPricePaise: product.originalPrice ? Math.round(product.originalPrice * 100) : undefined,
          discountPercentage: product.discountPercentage, unitPriceMinor: Math.round(product.price * 100), size: variant?.size ?? line.product.size, availability: { status: product.available === false || product.sizes?.length && !variant || variant && !variant.enabled ? "unavailable" as const : "available" as const, maxQuantity: variant?.maxQuantity ?? null, stockQuantity: variant?.maxQuantity ?? null } } : { availability: { status: "unavailable" as const, maxQuantity: 0 } }) } };
      });
      saveGuest(items.map(line => {
        const limit = getCartQuantityLimit(line.product);
        return limit > 0 && line.quantity > limit
          ? { ...line, quantity: limit, adjustedFrom: line.quantity } : line;
      }));
    }
  } catch { /* Keep the last display snapshot until the catalog is available. */ }
}
function applyBackend(cart: BackendCart, version: number) {
  if (version !== epoch || !account) return;
  const items = parseCartLines(cart.items).map(line => {
    const original = cart.items.find(item => item.id === line.id);
    const previous = state.items.find(item => item.id === line.id && item.quantity === line.quantity);
    return {
      ...line,
      adjustedFrom: original?.adjustedFrom ?? previous?.adjustedFrom,
      product: { ...line.product, slug: catalog.find(product => product.id === line.product.productId)?.slug },
      lineTotalPaise: original?.lineTotalPaise,
      needsAttention: original?.needsAttention,
    };
  });
  state = { items, hydrated: true, persistent: true, itemCount: cart.itemCount,
    subtotalPaise: cart.subtotalPaise, pending: false, error: "", accountId: account };
  emit();
}
function fail(error: unknown, version: number, refreshOnConflict = true) { if (version !== epoch) return; state = { ...state, pending: false, hydrated: true, error: error instanceof Error ? error.message : "Unable to update your cart." }; emit(); if (refreshOnConflict && error instanceof AuthError && error.status === 409) void cartActions.fetchCart().catch(() => {}); }
function flushQuantities() {
  for (const edit of edits.values()) edit.save();
}

function changeQuantity(id: string, quantity: number): Promise<void> {
  const item = state.items.find(line => line.id === id);
  if (!item || quantity > getCartQuantityLimit(item.product)) {
    return Promise.reject(new Error("Check size, availability and quantity."));
  }
  const current = edits.get(id);
  if (current?.timer !== undefined) {
    clearTimeout(current.timer);
    current.quantity = quantity;
    current.timer = setTimeout(current.save, quantityDelayMs);
    emit();
    return current.done;
  }

  const version = epoch;
  let ready!: () => void;
  const delay = new Promise<void>(resolve => { ready = resolve; });
  const edit: QuantityEdit = {
    quantity,
    save() {
      clearTimeout(edit.timer);
      edit.timer = undefined;
      ready();
    },
    done: queue.then(async () => {
      await delay;
      if (version !== epoch) return;
      const latest = state.items.find(line => line.id === id);
      try {
        // Tapping + then - during the delay needs no network request.
        const result = latest && latest.quantity !== edit.quantity
          ? await cartService.updateQuantity(id, edit.quantity) : null;
        if (edits.get(id) === edit) edits.delete(id);
        if (result) applyBackend(result, version);
        else emit();
      } catch (error) {
        if (edits.get(id) === edit) edits.delete(id);
        fail(error, version);
        throw error;
      }
    }),
  };
  queue = edit.done.catch(() => {});
  edits.set(id, edit);
  edit.timer = setTimeout(edit.save, quantityDelayMs);
  state = { ...state, error: "" };
  emit();
  return edit.done;
}

function mutation(task: () => Promise<BackendCart>, readOnly = false): Promise<void> {
  if (!account) return Promise.resolve();
  flushQuantities();
  const version = epoch;
  state = { ...state, pending: true, error: "" };
  emit();
  const run = queue.then(async () => {
    if (version !== epoch) return;
    try {
      applyBackend(await task(), version);
    } catch (error) {
      fail(error, version, !readOnly);
      throw error;
    }
  });
  queue = run.catch(() => {});
  return run;
}
export const cartActions = {
  getSnapshot,
  refreshCatalog,
  flushQuantities,
  refreshStock() {
    if (state.pending || edits.size || !state.items.length) return;
    if (account) void this.fetchCart().catch(() => {});
    else void refreshCatalog();
  },
  async setAccount(id: string | null): Promise<void> {
    // Initial guest hydration must preserve the bag across page reloads.
    if (account === id) return;
    account = id;
    const version = ++epoch;
    flushQuantities();
    edits.clear();
    queue = Promise.resolve();
    takeGuestSelection();
    if (!id) {
      state = guestState([], discardGuest(CART_STORAGE_KEY));
      emit();
      return;
    }
    if (!canTransfer(CART_STORAGE_KEY, id)) discardGuest(CART_STORAGE_KEY);
    state = { ...serverState, accountId: id, pending: true };
    emit();
    void refreshCatalog();
    await this.fetchCart();
    if (version === epoch) await this.mergeGuestCart();
  },
  fetchCart() { return mutation(() => cartService.fetchCart(), true); },
  addItem(product: CartProduct, quantity = 1) { return this.addToCart(product, quantity); },
  addToCart(product: CartProduct, quantity = 1): Promise<void> { if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return Promise.reject(new Error("Choose a valid quantity.")); if (!account) { const validated = parseCartLines([{ id: "new-item", product, quantity }])[0]; if (validated) saveGuest(addCartItem(getSnapshot().items, validated.product, quantity)); return Promise.resolve(); } return mutation(() => cartService.addToCart(product.productId, product.variantId ?? null, quantity)); },
  setQuantity(id: string, quantity: number) { return this.updateQuantity(id, quantity); },
  updateQuantity(id: string, quantity: number): Promise<void> { if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return Promise.reject(new Error("Choose a valid quantity.")); if (!account) { saveGuest(updateCartQuantity(getSnapshot().items, id, quantity)); return Promise.resolve(); } return changeQuantity(id, quantity); },
  removeItem(id: string) { return this.removeFromCart(id); },
  removeFromCart(id: string): Promise<void> { if (!account) { saveGuest(getSnapshot().items.filter(item => item.id !== id)); return Promise.resolve(); } return mutation(() => cartService.removeFromCart(id)); },
  clearCart(): Promise<void> { if (!account) { saveGuest([]); return Promise.resolve(); } return mutation(() => cartService.clearCart()); },
  mergeGuestCart(): Promise<void> {
    const owner = account;
    if (!owner || !canTransfer(CART_STORAGE_KEY, owner)) return Promise.resolve();
    const version = epoch;
    return mutation(() => withCustomerAuthLock(async () => {
      // Another tab may have completed the import while this tab waited.
      if (version !== epoch || !canTransfer(CART_STORAGE_KEY, owner)) return cartService.fetchCart();
      const guest = readStoredCart().items.filter(canMergeCartLine);
      if (!guest.length) {
        discardGuest(CART_STORAGE_KEY);
        return cartService.fetchCart();
      }
      const result = await cartService.mergeGuestCart(guest.map(({ product, quantity }) => ({
        productId: product.productId, variantId: product.variantId ?? null, quantity,
      })));
      if (version === epoch && canTransfer(CART_STORAGE_KEY, owner)) {
        discardGuest(CART_STORAGE_KEY);
        window.dispatchEvent(new Event("label-anaya:guest-cart-merged"));
      }
      return result;
    }));
  },
  replaceItems(items: unknown) { if (!account) saveGuest(parseCartLines(items)); },
  clearError() { state = { ...state, error: "" }; emit(); },
};
export function useCart() { return useSyncExternalStore(subscribe, getSnapshot, () => serverState); }
