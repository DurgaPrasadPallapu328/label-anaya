"use client";

import { useSyncExternalStore } from "react";
import { useSession } from "@/components/auth/session-provider";
import { withCustomerAuthLock } from "./auth/client";
import { messages, uuid, wishlistRequest, WishlistError, type SavedProduct } from "./wishlist-api";

import { canTransfer, discardGuest, WISHLIST_STORAGE_KEY as key } from "./guest-transfer";
const listeners = new Set<() => void>();
const initial = { owner: "", ids: new Set<string>(), items: [] as SavedProduct[], busy: false, ready: false, error: "", notice: "" };
let state = initial;
let generation = 0;
function publish(change: Partial<typeof state>) {
  state = { ...state, ...change };
  listeners.forEach(fn => fn());
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function parseWishlist(raw: string | null): string[] {
  try {
    const data = JSON.parse(raw || "[]");
    return Array.isArray(data) ? Array.from(new Set<string>(data.filter(id => typeof id === "string" && uuid.test(id)).map(id => id.toLowerCase()))) : [];
  } catch { return []; }
}
function guest() {
  return parseWishlist(localStorage.getItem(key));
}
function save(ids: Set<string>) {
  if (ids.size) localStorage.setItem(key, JSON.stringify(Array.from(ids)));
  else localStorage.removeItem(key);
}
function failure(error: unknown) {
  return error instanceof WishlistError ? error.message : "Could not update your wishlist. Check your connection and try again.";
}
function expired(error: unknown) {
  if (error instanceof WishlistError && error.message === messages[401]) {
    window.dispatchEvent(new Event("label-anaya:session-expired"));
  }
}
export function connectWishlist(owner: string) {
  if (state.owner === owner) return;
  const signingOut = owner === "guest" && state.owner && state.owner !== "guest";
  generation++;
  if (signingOut || (owner && owner !== "guest" && !canTransfer(key, owner))) discardGuest(key);
  publish({ ...initial, owner });
  if (signingOut) {
    publish({ ready: true });
    return;
  }
  if (owner) return fetchWishlist();
}
export function wishlistSnapshot() { return state; }
export async function fetchWishlist() {
  if (!state.owner || state.busy) return;
  const version = generation;
  const owner = state.owner;
  if (owner === "guest") {
    try { publish({ ids: new Set(guest()), ready: true, error: "" }); }
    catch { publish({ ready: true, error: "Browser storage is unavailable. Enable storage to save favourites." }); }
    return;
  }
  publish({ busy: true, error: "" });
  try {
    await withCustomerAuthLock(async () => {
      if (version !== generation) return;
      let warning = "";
      let skipped = 0;
      try {
        if (canTransfer(key, owner)) {
          const pending = guest();
          while (pending.length) {
            const productIds = pending.splice(0, 500);
            const result = await wishlistRequest("POST", "/merge", { productIds });
            if (version !== generation) return;
            skipped += result.skippedProductIds.length;
            const remaining = new Set(guest());
            productIds.forEach(id => remaining.delete(id));
            save(remaining);
          }
          discardGuest(key);
        }
      } catch (error) {
        if (version !== generation) return;
        if (error instanceof WishlistError && error.message === messages[401]) throw error;
        warning = "Some guest favourites could not be synced. Retry to finish saving them.";
      }
      const data: { productIds: string[]; items: SavedProduct[] } = await wishlistRequest("GET");
      if (version !== generation) return;
      publish({ ids: new Set(data.productIds), items: data.items.sort((a,b) => Date.parse(b.addedAt) - Date.parse(a.addedAt)),
        ready: true, error: warning, notice: skipped ? "Some unavailable products could not be saved." : "" });
    });
  } catch (error) {
    if (version === generation) { publish({ error: failure(error) }); expired(error); }
  } finally { if (version === generation) publish({ busy: false }); }
}
export const movedToBagNotice = "Moved to your bag";

async function change(id?: string, transferring = false, onAddStart?: () => void) {
  if (!state.ready || state.busy || (id !== undefined && !uuid.test(id))) return;
  const version = generation;
  const before = state.ids;
  const adding = id && !before.has(id);
  const ids = new Set(id ? Array.from(before) : []);
  if (id) { if (adding) ids.add(id); else ids.delete(id); }
  publish({ ids, busy: true, notice: "", error: "" });
  // Match the optimistic heart fill, independently of network or auth-lock delays.
  if (adding && onAddStart) {
    try { onAddStart(); } catch { /* Optional animation must never block saving. */ }
  }
  try {
    if (state.owner === "guest") {
      save(ids);
      if (!ids.size) discardGuest(key);
    } else {
      await withCustomerAuthLock(async () => {
        if (version !== generation) return;
        if (adding) await wishlistRequest("POST", "", { productId: id });
        else await wishlistRequest("DELETE", id ? "/" + id : "");
      });
    }
    if (version !== generation) return;
    const notice = adding ? "Saved to wishlist" : id ? "Removed from wishlist" : "Wishlist cleared";
    publish({ busy: false, notice: transferring ? movedToBagNotice : notice,
      items: state.items.filter(item => ids.has(item.productId)) });
    if (adding && state.owner !== "guest") await fetchWishlist();
  } catch (error) {
    if (version !== generation) return;
    publish({ ids: before, busy: false, error: failure(error) });
    expired(error);
  }
}
export const toggleWishlist = (id: string, onAddStart?: () => void) => change(id, false, onAddStart);
// Transfers specify the destination state so retries never undo an existing save.
export async function setWishlistSaved(id: string, saved: boolean, owner: string, onAddStart?: () => void) {
  if (!owner || state.owner !== owner || !state.ready || state.busy || !uuid.test(id)) return false;
  const version = generation;
  if (state.ids.has(id) !== saved) await change(id, !saved, onAddStart);
  return version === generation && !state.busy && state.ids.has(id) === saved;
}
export const clearWishlist = () => change();
export function notifyWishlist(notice: string) { publish({ notice }); }
export function useWishlist() {
  const { status, user } = useSession();
  const owner = status === "guest" ? "guest" : user?.id || "";
  const current = useSyncExternalStore(subscribe, wishlistSnapshot, () => initial);
  return current.owner === owner ? current : initial;
}
