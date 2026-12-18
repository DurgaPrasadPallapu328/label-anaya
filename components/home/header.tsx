import { Suspense } from "react";
import { WishlistLink } from "@/components/shop/wishlist-link";
import { NavbarBrand } from "./navbar-brand";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { MobileMenu } from "./mobile-menu";
import { SearchDialog } from "./search-dialog";
import { CategoryNavigation } from "./shop-dropdown";
import { CartBagLink } from "@/components/cart/cart-bag-link";
import { getCategories } from "@/lib/category-api";
import type { Category } from "@/lib/categories";
import { unstable_rethrow } from "next/navigation";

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
  let categories: Category[] = [];

  try {
    categories = await getCategories();
  } catch (error) {
    unstable_rethrow(error);
    console.error("Unable to load navigation categories:", error);
  }

  return (
    <HeaderContent
      currentPage={currentPage}
      categories={categories}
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
