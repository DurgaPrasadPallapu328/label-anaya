import { safeReturnTo } from "@/lib/auth/validation";

/** Opens the shared drawer without introducing a second cart store. */
export function openCartDrawer(trigger?: HTMLElement | null) {
  window.dispatchEvent(new CustomEvent("label-anaya:open-cart", { detail: trigger ?? document.activeElement }));
}

const selectionKey = "label-anaya:guest-checkout-selection";

export function takeGuestSelection(): string[] {
  try {
    const saved = sessionStorage.getItem(selectionKey);
    sessionStorage.removeItem(selectionKey);
    const keys: unknown = JSON.parse(saved ?? "[]");
    if (Array.isArray(keys) && keys.every(key => typeof key === "string")) return keys;
  } catch { /* Ask the customer to reselect when storage is unavailable. */ }
  return [];
}

export function drawerLoginPath(keys: string[]) {
  try { sessionStorage.setItem(selectionKey, JSON.stringify(keys)); } catch { /* Optional storage. */ }
  const { pathname, search, hash } = window.location;
  const page = new URL(safeReturnTo(pathname + search + hash), window.location.origin);
  page.searchParams.set("resumeBag", "1");
  page.searchParams.set("restoreSelection", "1");
  return "/login?returnTo=" + encodeURIComponent(page.pathname + page.search + page.hash);
}
