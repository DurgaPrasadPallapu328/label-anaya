import { Suspense } from "react";
import { WishlistLink } from "@/components/shop/wishlist-link";
import { NavbarBrand } from "./navbar-brand";
import { AccountNavigation } from "@/components/auth/account-navigation";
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

            <AccountNavigation />
          </div>
        </div>
      </header>
    </Suspense>
  );
}
