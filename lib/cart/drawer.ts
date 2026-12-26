import { safeReturnTo } from "@/lib/auth/validation";

/** Opens the shared drawer without introducing a second cart store. */
export function openCartDrawer(trigger?: HTMLElement | null) {
  window.dispatchEvent(new CustomEvent("label-anaya:open-cart", { detail: trigger ?? document.activeElement }));
}

export function drawerLoginPath() {
  const { pathname, search, hash } = window.location;
  const page = new URL(safeReturnTo(pathname + search + hash), window.location.origin);
  page.searchParams.set("resumeBag", "1");
  return "/login?returnTo=" + encodeURIComponent(page.pathname + page.search + page.hash);
}
