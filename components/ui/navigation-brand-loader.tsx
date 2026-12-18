"use client";

import { useRouter } from "next/navigation";
import { useTransition, type MouseEvent, type ReactNode } from "react";
import { BrandLoader } from "./brand-loader";

export function NavigationBrandLoader({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function navigate(event: MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute("download") || (anchor.target && anchor.target !== "_self")) return;
    const destination = new URL(anchor.href);
    if (destination.origin !== location.origin || !["http:", "https:"].includes(destination.protocol)) return;
    if (destination.pathname === location.pathname && destination.search === location.search) return;
    event.preventDefault();
    // Keep the revealed shared Suspense boundary on screen until the route is ready.
    startTransition(() => router.push(destination.pathname + destination.search + destination.hash));
  }

  return (
    <div style={{ display: "contents" }} onClickCapture={navigate}>
      {children}
      {pending && <div data-navigation-loader="" className="anaya-navigation-overlay"><BrandLoader /></div>}
    </div>
  );
}
