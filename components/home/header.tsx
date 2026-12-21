import { Suspense } from "react";
import { WishlistLink } from "@/components/shop/wishlist-link";
import { NavbarBrand } from "./navbar-brand";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { MobileMenu } from "./mobile-menu";
import { SearchDialog } from "./search-dialog";
import { CategoryNavigation } from "./shop-dropdown";
import { CartBagLink } from "@/components/cart/cart-bag-link";
import { getCategories } from "@/api/categories";
import type { Category } from "@/lib/categories";

type HeaderProps = {
  currentPage?: "home" | "cart" | "product" | "wishlist";
};

export function Header({ currentPage = "home" }: HeaderProps) {
  return (
    <Suspense fallback={null}>
      <HeaderWithCategories currentPage={currentPage} />
    </Suspense>
  );
}

async function HeaderWithCategories({
  currentPage = "home",
}: HeaderProps) {
  const result = await getCategories();

  return (
    <HeaderContent
      currentPage={currentPage}
      categories={result.success ? result.data : []}
    />
  );
}

function HeaderContent({
  currentPage = "home",
  categories,
}: HeaderProps & {
  categories: readonly Category[];
}) {
  return (
    <header className="site-header">
      <div className="header-inner relative mx-auto flex h-full items-center justify-between">
        <MobileMenu
          currentPage={currentPage}
          categories={categories}
        />

        <NavbarBrand />

        <CategoryNavigation categories={categories} />

        <div className="header-actions ml-auto flex items-center">
          <SearchDialog categories={categories} />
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
  );
}
