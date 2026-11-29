import { Suspense } from "react";
import { WishlistLink } from "@/components/shop/wishlist-link";
import { NavbarBrand } from "./navbar-brand";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { MobileMenu } from "./mobile-menu";
import { SearchDialog } from "./search-dialog";
import { ShopDropdown } from "./shop-dropdown";
import { CartBagLink } from "@/components/cart/cart-bag-link";
import { getCategories } from "@/lib/category-api";
import type { Category } from "@/lib/categories";
import { unstable_rethrow } from "next/navigation";

type HeaderProps = {
  currentPage?: "home" | "cart" | "product" | "wishlist";
};

export function Header({ currentPage = "home" }: HeaderProps) {
  return (
    <Suspense
      fallback={
        <HeaderContent
          currentPage={currentPage}
          categories={[]}
        />
      }
    >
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

        <nav
          className="desktop-navigation hidden items-center lg:flex"
          aria-label="Main navigation"
        >
          <Link
            href="/"
            aria-current={currentPage === "home" ? "page" : undefined}
            className={currentPage === "home" ? "home-link" : "nav-link"}
          >
            Home
          </Link>

          <ShopDropdown categories={categories} />
        </nav>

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