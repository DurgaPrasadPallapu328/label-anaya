"use client";

import { useWishlist } from "@/lib/wishlist";
import Link from "next/link";
import { useClientPathname } from "@/components/ui/use-client-pathname";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { navigationCategories } from "@/lib/categories";
import { useCart } from "@/lib/cart/store";
import { openCartDrawer } from "@/lib/cart/drawer";
import { AccountNavigation } from "@/components/auth/account-navigation";

export function MobileMenu() {
  const { ids } = useWishlist();
  const pathname = useClientPathname();
  const { itemCount } = useCart();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const openBagAfterClose = useRef(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const fullNavigation = window.matchMedia("(min-width: 768px)");
    // Native close releases the top layer, backdrop and CSS scroll lock together.
    const closeOnFullNavigation = () => { if (fullNavigation.matches) dialog.current?.close(); };
    fullNavigation.addEventListener("change", closeOnFullNavigation);
    return () => fullNavigation.removeEventListener("change", closeOnFullNavigation);
  }, []);

  return (
    <div className="mobile-navigation-trigger">
      {/* Form extensions can add fdprocessedid before React hydrates this control. */}
      <button suppressHydrationWarning ref={trigger} type="button" className="icon-button menu-trigger" aria-label="Open navigation" aria-expanded={open} aria-controls="mobile-navigation" onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
        <Icon name="menu" />
      </button>
      <dialog ref={dialog} id="mobile-navigation" aria-labelledby="mobile-menu-title" className="mobile-menu bg-cream" onClose={() => {
        setOpen(false);
        if (openBagAfterClose.current) {
          openBagAfterClose.current = false;
          // The menu has left the top layer; return focus to its visible trigger
          // when the shared bag drawer subsequently closes.
          openCartDrawer(trigger.current);
        }
      }} onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
        <div className="menu-content">
          <div className="flex items-center justify-between gap-4 border-b border-olive/20 pb-5">
            <h2 id="mobile-menu-title" className="text-2xl">Label Anaya</h2>
            <button type="button" className="icon-button" aria-label="Close navigation" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
          </div>
          <nav aria-label="Mobile navigation" className="mt-5 flex flex-col" onClick={(event) => { if ((event.target as HTMLElement).closest("a")) dialog.current?.close(); }}>
            <Link href="/" aria-current={pathname === "/" ? "page" : undefined} className="drawer-link">Home</Link>
            <div className="my-3 border-t border-olive/20" />
            {navigationCategories.map((category) => <Link key={category.slug} href={`/shop/${category.slug}`} aria-current={pathname === `/shop/${category.slug}` ? "page" : undefined} className="drawer-link">{category.name}</Link>)}
            <div className="my-3 border-t border-olive/20" />
            <Link href="/wishlist" aria-current={pathname === "/wishlist" ? "page" : undefined} className="drawer-link">Wishlist ({ids.size})</Link>
            <button type="button" aria-haspopup="dialog" className="drawer-link text-left" onClick={() => { openBagAfterClose.current = true; dialog.current?.close(); }}>Shopping bag ({itemCount})</button>
            <AccountNavigation mobile />
          </nav>
        </div>
      </dialog>
    </div>
  );
}
