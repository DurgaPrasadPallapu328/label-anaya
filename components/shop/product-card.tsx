"use client";

import Image from "next/image";
import Link from "next/link";
import { WishlistHeart } from "./wishlist-controls";
import type { Product } from "@/lib/products";
import { ProductPrice } from "./product-price";

export function ProductCard({ product }: { product: Product }) {
  return (
    <article className="relative h-full min-w-0 rounded-xl bg-peach p-2 motion-safe:transition-[transform,box-shadow] motion-safe:duration-200 sm:p-3 [@media(hover:hover)]:hover:-translate-y-1 [@media(hover:hover)]:hover:shadow-md">
      <Link href={`/products/${product.slug}`} className="group flex h-full flex-col rounded-lg">
        <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-cream">
          <Image src={product.image} alt={product.name} fill sizes="(min-width: 1280px) 280px, (min-width: 1024px) 22vw, (min-width: 768px) 30vw, 44vw" className="object-cover" />
        </div>
        <div className="flex flex-1 flex-col px-1 pb-2 pt-4 text-center sm:px-2 sm:pb-3">
          <h2 className="line-clamp-2 min-h-[2.75rem] break-words text-sm leading-snug text-foreground group-hover:text-olive sm:min-h-[3.125rem] sm:text-lg">{product.name}</h2>
          <ProductPrice price={product.price} originalPrice={product.originalPrice} demoDiscount={product.demoDiscount} />
        </div>
      </Link>
      <WishlistHeart id={product.id} name={product.name} className="absolute right-3 top-3 sm:right-4 sm:top-4" />
    </article>
  );
}
