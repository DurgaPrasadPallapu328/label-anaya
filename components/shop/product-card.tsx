import Image from "next/image";
import Link from "next/link";
import { WishlistHeart } from "./wishlist-controls";
import { productIsUnavailable, type Product } from "@/lib/products";
import { ProductPrice } from "./product-price";
import { StockRibbon } from "./stock-ribbon";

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
        className="object-contain"
      />
      {unavailable && <StockRibbon />}
    </div>
  );
  const details = (
    <div className="flex flex-col pt-2 text-left">
      <h2 className="line-clamp-2 break-words text-base leading-snug text-foreground group-hover:text-olive sm:text-lg">{product.name}</h2>
      <ProductPrice price={product.price} averageRating={product.averageRating} reviewCount={product.reviewCount} originalPrice={product.originalPrice} demoDiscount={product.demoDiscount} align="start" />
    </div>
  );

  return (
    <article className="relative h-full min-w-0">
      <Link href={`/products/${product.slug}`} className="group block">
        {media}
        {details}
      </Link>
      <WishlistHeart id={product.id} name={product.name}
        className="absolute right-2 top-2 z-10 sm:right-3 sm:top-3" />
    </article>
  );
}
