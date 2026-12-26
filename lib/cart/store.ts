"use client";
import { useSyncExternalStore } from "react";
import { AuthError } from "@/lib/auth/client";
import { addCartItem, canMergeCartLine, getCartItemCount, getCartSubtotal, parseCartLines, updateCartQuantity, type CartLine, type CartProduct } from "./domain";
import { cartService, type BackendCart } from "./service";
import { CART_STORAGE_KEY, decodeCartSnapshot, readStoredCart, writeStoredCart } from "./storage";
import type { Product } from "@/lib/products";
interface CartState { items: readonly CartLine[]; hydrated: boolean; persistent: boolean; itemCount: number; subtotalPaise: number; pending: boolean; error: string; accountId: string | null }
const serverState: CartState = { items: [], hydrated: false, persistent: true, itemCount: 0, subtotalPaise: 0, pending: false, error: "", accountId: null };
let state = serverState;
let account: string | null = null;
let epoch = 0;
let queue: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();
function emit() { listeners.forEach(listener => listener()); }
function guestState(items: readonly CartLine[], persistent: boolean): CartState { return { items, hydrated: true, persistent, itemCount: getCartItemCount(items), subtotalPaise: getCartSubtotal(items), pending: false, error: "", accountId: null }; }
function getSnapshot() { if (typeof window === "undefined") return serverState; if (!state.hydrated && account === null) { const stored = readStoredCart(); state = guestState(stored.items, stored.persistent); } return state; }
function onStorage(event: StorageEvent) { if (account || event.key !== CART_STORAGE_KEY && event.key !== null) return; state = guestState(decodeCartSnapshot(event.newValue), true); emit(); }
function subscribe(listener: () => void) { listeners.add(listener); if (listeners.size === 1) window.addEventListener("storage", onStorage); return () => { listeners.delete(listener); if (!listeners.size) window.removeEventListener("storage", onStorage); }; }
function saveGuest(items: readonly CartLine[]) { if (account) return; state = guestState(items, writeStoredCart(items)); emit(); }
let catalog: Product[] = [];
async function refreshCatalog() {
  try {
    const response = await fetch("/api/products", { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok || !payload.success || !Array.isArray(payload.data)) return;
    catalog = payload.data as Product[];
    if (account) {
      state = { ...state, items: state.items.map(line => ({ ...line, product: { ...line.product, slug: catalog.find(product => product.id === line.product.productId)?.slug } })) }; emit();
    } else {
      const items = readStoredCart().items.map(line => {
        const product = catalog.find(value => value.id === line.product.productId);
        const variant = product?.sizes?.find(value => value.variantId === line.product.variantId);
        return { ...line, product: { ...line.product, ...(product ? { name: product.name, slug: product.slug, imageUrl: product.image, unitPriceMinor: Math.round(product.price * 100), size: variant?.size ?? line.product.size, availability: { status: product.available === false || product.sizes?.length && !variant || variant && !variant.enabled ? "unavailable" as const : "available" as const, maxQuantity: variant?.maxQuantity ?? null } } : { availability: { status: "unavailable" as const, maxQuantity: 0 } }) } };
      });
      saveGuest(items);
    }
  } catch { /* Keep the last display snapshot until the catalog is available. */ }
}
function applyBackend(cart: BackendCart, version: number) { if (version !== epoch || !account) return; const items = parseCartLines(cart.items).map(line => { const original = cart.items.find(item => item.id === line.id); return { ...line, product: { ...line.product, slug: catalog.find(product => product.id === line.product.productId)?.slug }, lineTotalPaise: original?.lineTotalPaise, needsAttention: original?.needsAttention }; }); state = { items, hydrated: true, persistent: true, itemCount: cart.itemCount, subtotalPaise: cart.subtotalPaise, pending: false, error: "", accountId: account }; emit(); }
function fail(error: unknown, version: number) { if (version !== epoch) return; state = { ...state, pending: false, hydrated: true, error: error instanceof Error ? error.message : "Unable to update your cart." }; emit(); if (error instanceof AuthError && error.status === 409) void cartActions.fetchCart().catch(() => {}); }
function mutation(task: () => Promise<BackendCart>): Promise<void> { if (!account) return Promise.resolve(); const version = epoch; state = { ...state, pending: true, error: "" }; emit(); const run = queue.then(async () => { if (version !== epoch) return; try { applyBackend(await task(), version); } catch (error) { fail(error, version); throw error; } }); queue = run.catch(() => {}); return run; }
export const cartActions = {
  refreshCatalog,
  setAccount(id: string | null): Promise<void> { if (account === id) return Promise.resolve(); account = id; epoch++; queue = Promise.resolve(); if (!id) { const stored = readStoredCart(); state = guestState(stored.items, stored.persistent); emit(); void refreshCatalog(); return Promise.resolve(); } state = { ...serverState, accountId: id, pending: true }; emit(); void refreshCatalog(); return this.fetchCart().then(async () => { if (account !== id) return; const guest = readStoredCart().items; if (guest.length) await this.mergeGuestCart(); }); },
  async fetchCart() { if (!account) return; const version = epoch; state = { ...state, pending: true, error: "" }; emit(); try { applyBackend(await cartService.fetchCart(), version); } catch (error) { fail(error, version); throw error; } },
  addItem(product: CartProduct, quantity = 1) { return this.addToCart(product, quantity); },
  addToCart(product: CartProduct, quantity = 1): Promise<void> { if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return Promise.reject(new Error("Choose a valid quantity.")); if (!account) { const validated = parseCartLines([{ id: "new-item", product, quantity }])[0]; if (validated) saveGuest(addCartItem(getSnapshot().items, validated.product, quantity)); return Promise.resolve(); } return mutation(() => cartService.addToCart(product.productId, product.variantId ?? null, quantity)); },
  setQuantity(id: string, quantity: number) { return this.updateQuantity(id, quantity); },
  updateQuantity(id: string, quantity: number): Promise<void> { if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return Promise.reject(new Error("Choose a valid quantity.")); if (!account) { saveGuest(updateCartQuantity(getSnapshot().items, id, quantity)); return Promise.resolve(); } return mutation(() => cartService.updateQuantity(id, quantity)); },
  removeItem(id: string) { return this.removeFromCart(id); },
  removeFromCart(id: string): Promise<void> { if (!account) { saveGuest(getSnapshot().items.filter(item => item.id !== id)); return Promise.resolve(); } return mutation(() => cartService.removeFromCart(id)); },
  clearCart(): Promise<void> { if (!account) { saveGuest([]); return Promise.resolve(); } return mutation(() => cartService.clearCart()); },
  mergeGuestCart(): Promise<void> {
    if (!account) return Promise.resolve();
    const guest = readStoredCart().items.filter(canMergeCartLine);
    if (!guest.length) return Promise.resolve();
    const version = epoch;
    return mutation(async () => {
      const result = await cartService.mergeGuestCart(guest.map(({ product, quantity }) => ({
        productId: product.productId, variantId: product.variantId ?? null, quantity,
      })));
      if (version === epoch) {
        const merged = new Set(guest.map(line => line.id));
        const remaining = readStoredCart().items.filter(line => !merged.has(line.id));
        if (remaining.length) writeStoredCart(remaining);
        else window.localStorage.removeItem(CART_STORAGE_KEY);
        window.dispatchEvent(new Event("label-anaya:guest-cart-merged"));
      }
      return result;
    });
  },
  replaceItems(items: unknown) { if (!account) saveGuest(parseCartLines(items)); },
  clearError() { state = { ...state, error: "" }; emit(); },
};
export function useCart() { return useSyncExternalStore(subscribe, getSnapshot, () => serverState); }
