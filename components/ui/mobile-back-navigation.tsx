"use client";

import { useRouter } from "next/navigation";
import { useClientPathname } from "./use-client-pathname";
import { Icon } from "./icon";
import { navigateWithBrandLoader } from "./navigation-brand-loader";

export function MobileBackNavigation() {
  const pathname = useClientPathname();
  const router = useRouter();

  if (!pathname || ["/", "/login", "/register", "/forgot-password"].includes(pathname)) return null;

  function goBack() {
    if (window.history.length > 1) {
      router.back();
      return;
    }
    // Direct links still have a destination when there is no previous page.
    const path = window.location.pathname;
    const fallback = path.startsWith("/products/") ? "/shop"
      : ["/register", "/forgot-password", "/reset-password"].includes(path) ? "/login"
      : path.slice(0, path.lastIndexOf("/")) || "/";
    navigateWithBrandLoader(fallback);
  }

  return <nav className="mobile-back-navigation" data-inline={pathname === "/wishlist" || pathname === "/checkout" || pathname === "/account/change-password" || pathname.startsWith("/account/addresses/")} aria-label="Back navigation">
    <button type="button" className="mobile-back-button" aria-label="Go back" onClick={goBack}>
      <Icon name="chevron" className="rotate-90" />
      <span>Back</span>
    </button>
  </nav>;
}
