"use client";

import Image from "next/image";
import Link from "next/link";
import { WishlistHeart } from "./wishlist-controls";
import { productIsUnavailable, type Product } from "@/lib/products";
import { ProductPrice } from "./product-price";

function availabilityLabel(product: Product) {
  return product.availability === "made_to_order" ? "Made to order" : "In stock";
}

export function ProductCard({ product }: { product: Product }) {
  const unavailable = productIsUnavailable(product);
  const media = (
    <div className="relative aspect-[2/3] overflow-hidden bg-cream">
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
    <div className="flex flex-col pt-2 text-left">
      <h2 className={`line-clamp-2 break-words text-base leading-snug text-foreground sm:text-lg ${unavailable ? "" : "group-hover:text-olive"}`}>{product.name}</h2>
      {!unavailable && <p className="mt-0.5 text-sm leading-snug text-muted">{availabilityLabel(product)}</p>}
      <ProductPrice price={product.price} originalPrice={product.originalPrice} demoDiscount={product.demoDiscount} align="start" />
    </div>
  );

  return (
    <article
      className="relative h-full min-w-0"
      aria-label={unavailable ? `${product.name}, out of stock` : undefined}
    >
      {unavailable ? (
        <div className="flex h-full flex-col">
          {media}
          {details}
        </div>
      ) : (
        <>
          <div className="relative">
            <Link href={`/products/${product.slug}`} className="group block" aria-label={product.name}>
              {media}
            </Link>
            <WishlistHeart id={product.id} name={product.name} className="absolute right-2 top-2 z-10 sm:right-3 sm:top-3" />
          </div>
          <Link href={`/products/${product.slug}`} className="group block">
            {details}
          </Link>
        </>
      )}
    </article>
  );
}
