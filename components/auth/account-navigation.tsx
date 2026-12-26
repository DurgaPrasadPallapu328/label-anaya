"use client";

import { useWishlist } from "@/lib/wishlist";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Icon } from "@/components/ui/icon";
import { useSession } from "./session-provider";
import { LogoutButton } from "./logout-button";
import "./auth.css";

export function AccountNavigation({ mobile = false }: { mobile?: boolean }) {
  const { user, status } = useSession();
  const { ids } = useWishlist();
  const pathname = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (menu.current) menu.current.open = false;
    const dismiss = (event: PointerEvent) => { if (menu.current && !menu.current.contains(event.target as Node)) menu.current.open = false; };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape" && menu.current?.open) { menu.current.open = false; menu.current.querySelector("summary")?.focus(); } };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", dismiss); document.removeEventListener("keydown", escape); };
  }, [pathname]);
  if (status === "loading") return mobile ? <span className="drawer-link" role="status">Checking account…</span> : <button className="icon-button" disabled aria-label="Checking account"><Icon name="account" /></button>;
  if (!user) return <Link href={status === "error" ? "/account" : "/login"} className={mobile ? "drawer-link" : "icon-button"} aria-label={mobile ? undefined : "Your account"}>{mobile ? "Your account" : <Icon name="account" />}</Link>;
  const links = <>{!mobile && <p className="text-olive">Hello, {user.firstName}</p>}<Link className={mobile ? "drawer-link" : undefined} href="/account">My Account</Link>{!mobile && <Link href="/account/addresses">Addresses</Link>}{!mobile && <Link href="/wishlist">Wishlist ({ids.size})</Link>}<Link className={mobile ? "drawer-link" : undefined} href="/account/orders">My Orders</Link><Link className={mobile ? "drawer-link" : undefined} href="/account/reviews">My Reviews</Link><Link className={mobile ? "drawer-link" : undefined} href="/account/change-password">Change Password</Link><LogoutButton className={mobile ? "drawer-link text-left" : undefined} /></>;
  return mobile ? <>{links}</> : <details className="account-menu" ref={menu}><summary className="icon-button" aria-label="Your account"><Icon name="account" /></summary><div className="account-menu-panel">{links}</div></details>;
}
