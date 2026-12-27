"use client";

import Link from "next/link";
import { CartDrawerButton } from "@/components/cart/cart-bag-link";
import { Icon } from "@/components/ui/icon";
import { useCart } from "@/lib/cart/store";
import { useWishlist } from "@/lib/wishlist";
import { LogoutButton } from "./logout-button";

const row = "flex w-full items-center gap-3 py-4 text-left hover:text-olive sm:gap-4";

export function AccountShortcuts() {
  const cart = useCart();
  const wishlist = useWishlist();
  const shortcuts = [
    { icon: "truck", title: "My Orders", hint: "Track and manage your orders", href: "/account/orders" },
    { icon: "pin", title: "Saved Addresses", hint: "Manage delivery addresses", href: "/account/addresses" },
    { icon: "heart", title: "My Wishlist", hint: "View your saved products", href: "/wishlist", count: wishlist.ready && wishlist.ids.size },
    { icon: "bag", title: "Shopping Bag", hint: "View items in your bag", count: cart.hydrated && cart.itemCount },
  ] as const;

  return <div className="min-w-0 space-y-4 md:flex md:flex-col">
    <nav aria-label="Quick access" className="md:grid md:grow md:auto-rows-fr divide-y divide-olive/15 rounded-xl border border-olive/15 bg-[#fffaf5] px-4 sm:px-6">
      {shortcuts.map(item => {
        const content = <>
          <Icon name={item.icon} className="size-6 shrink-0 text-olive" />
          <span className="min-w-0 flex-1">
            <span className="block text-lg text-olive">{item.title}</span>
            <span className="block text-sm text-muted">{item.hint}</span>
          </span>
          {"count" in item && !!item.count && <span className="rounded-full bg-pale-olive px-2 py-0.5 text-sm text-olive">{item.count}</span>}
          <Icon name="chevron" className="size-4 shrink-0 -rotate-90 text-olive" />
        </>;
        return "href" in item
          ? <Link key={item.title} className={row} href={item.href}>{content}</Link>
          : <CartDrawerButton key={item.title} className={row}>{content}</CartDrawerButton>;
      })}
    </nav>
    <LogoutButton className="account-signout flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#6a2438]/25 bg-[#fffaf5] text-[#6a2438] hover:bg-peach disabled:opacity-50">
      <Icon name="logout" className="size-5" />Sign Out
    </LogoutButton>
  </div>;
}
