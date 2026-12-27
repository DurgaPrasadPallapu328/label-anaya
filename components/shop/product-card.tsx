"use client";

import { useState } from "react";
import { useSession } from "@/components/auth/session-provider";
import { navigateWithBrandLoader } from "@/components/ui/navigation-brand-loader";
import { buyNowPath } from "@/lib/checkout/buy-now";
import { preparePurchase } from "@/lib/product-purchase";
import Image from "next/image";
import Link from "next/link";
import { WishlistHeart } from "./wishlist-controls";
import { productIsUnavailable, type Product } from "@/lib/products";
import { ProductPrice } from "./product-price";

function CardPurchase({ product }: { product: Product }) {
  const { user } = useSession();
  const [error, setError] = useState("");
  return <form className="mt-3 flex flex-wrap gap-2" onSubmit={event => {
    event.preventDefault();
    try {
      const size = String(new FormData(event.currentTarget).get("size") ?? "");
      navigateWithBrandLoader(buyNowPath(preparePurchase(product, size, 1), 1, !!user));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Please try again.");
    }
  }}>
    {!!product.sizes?.length && <select name="size" required defaultValue="" aria-label={"Size for " + product.name}
      className="min-h-11 min-w-0 rounded-md border border-olive/40 px-2">
      <option value="" disabled>Size</option>
      {product.sizes.map(option => <option key={option.variantId} value={option.size}
        disabled={!option.enabled || option.maxQuantity === 0}>{option.size}</option>)}
    </select>}
    <button type="submit" className="min-h-11 grow rounded-md bg-olive px-3 text-white">Buy Now</button>
    {error && <p role="alert">{error}</p>}
  </form>;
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
      <ProductPrice price={product.price} averageRating={product.averageRating} reviewCount={product.reviewCount} originalPrice={product.originalPrice} demoDiscount={product.demoDiscount} align="start" />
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
          <CardPurchase product={product} />
        </>
      )}
    </article>
  );
}
