import { Suspense } from "react";
import { WishlistLink } from "@/components/shop/wishlist-link";
import { NavbarBrand } from "./navbar-brand";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { MobileMenu } from "./mobile-menu";
import { SearchDialog } from "./search-dialog";
import { CategoryNavigation } from "./category-navigation";
import { CartBagLink } from "@/components/cart/cart-bag-link";

export function Header() {
  return (
    <Suspense fallback={null}>
      <header className="site-header">
        <div className="header-inner relative mx-auto flex h-full items-center justify-between">
          <MobileMenu />

          <NavbarBrand />

          <CategoryNavigation />

          <div className="header-actions ml-auto flex items-center">
            <SearchDialog />
            <WishlistLink />
            <CartBagLink />

            <Link
              href="/login"
              className="icon-button"
              aria-label="Your account"
            >
              <Icon name="account" />
            </Link>
          </div>
        </div>
      </header>
    </Suspense>
  );
}
