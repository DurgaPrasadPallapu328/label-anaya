"use client";

import Image from "next/image";
import Link from "next/link";
import { WishlistHeart } from "./wishlist-controls";
import { productIsUnavailable, type Product } from "@/lib/products";
import { ProductPrice } from "./product-price";

export function ProductCard({ product }: { product: Product }) {
  const unavailable = productIsUnavailable(product);
  const media = (
    <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-cream">
      <Image
        src={product.image}
        alt={product.name}
        fill
        draggable={false}
        sizes="(min-width: 1280px) 280px, (min-width: 1024px) 22vw, (min-width: 768px) 30vw, 44vw"
        className={`object-contain ${unavailable ? "scale-105 blur-[2px] sm:blur-[3px]" : ""}`}
      />
      {unavailable && (
        <span className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/90 px-2 py-1 text-[10px] font-semibold tracking-wide text-[#6a2438] shadow-sm sm:px-3 sm:text-xs">
          Out of Stock
        </span>
      )}
    </div>
  );
  const details = (
    <div className="flex flex-1 flex-col px-1 pb-2 pt-4 text-center sm:px-2 sm:pb-3">
      <h2 className={`line-clamp-2 min-h-[2.75rem] break-words text-sm leading-snug text-foreground sm:min-h-[3.125rem] sm:text-lg ${unavailable ? "" : "group-hover:text-olive"}`}>{product.name}</h2>
      <ProductPrice price={product.price} originalPrice={product.originalPrice} demoDiscount={product.demoDiscount} />
    </div>
  );

  return (
    <article
      className={`relative h-full min-w-0 rounded-xl bg-peach p-2 sm:p-3 ${unavailable ? "" : "motion-safe:transition-[transform,box-shadow] motion-safe:duration-200 [@media(hover:hover)]:hover:-translate-y-1 [@media(hover:hover)]:hover:shadow-md"}`}
      aria-label={unavailable ? `${product.name}, out of stock` : undefined}
    >
      {unavailable ? (
        <div className="flex h-full flex-col rounded-lg">
          {media}
          {details}
        </div>
      ) : (
        <>
          <div className="relative">
            <Link href={`/products/${product.slug}`} className="group block rounded-lg" aria-label={product.name}>
              {media}
            </Link>
            <WishlistHeart id={product.id} name={product.name} className="absolute right-2 top-2 z-10 sm:right-3 sm:top-3" />
          </div>
          <Link href={`/products/${product.slug}`} className="group flex flex-1 flex-col rounded-lg">
            {details}
          </Link>
        </>
      )}
    </article>
  );
}
