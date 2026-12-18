"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Category } from "@/lib/categories";

export function CategoryNavigation({ categories }: { categories: readonly Category[] }) {
  const pathname = usePathname();
  return (
    <nav className="desktop-navigation" aria-label="Main navigation">
      <Link href="/" className="nav-link" aria-current={pathname === "/" ? "page" : undefined}>Home</Link>
      {categories.map(category => {
        const href = `/shop/${category.slug}`;
        return <Link key={category.id} href={href} className="nav-link" aria-current={pathname === href ? "page" : undefined}>{category.name}</Link>;
      })}
    </nav>
  );
}
