"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navigationCategories } from "@/lib/categories";

export function CategoryNavigation() {
  const pathname = usePathname();
  return (
    <nav className="desktop-navigation" aria-label="Main navigation">
      <Link href="/" className="nav-link" aria-current={pathname === "/" ? "page" : undefined}>Home</Link>
      {navigationCategories.map(category => {
        const href = `/shop/${category.slug}`;
        return <Link key={category.slug} href={href} className="nav-link" aria-current={pathname === href ? "page" : undefined}>{category.name}</Link>;
      })}
    </nav>
  );
}
