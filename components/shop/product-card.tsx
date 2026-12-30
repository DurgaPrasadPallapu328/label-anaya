import Image from "next/image";
import Link from "next/link";
import { WishlistHeart } from "./wishlist-controls";
import { productIsUnavailable, type Product } from "@/lib/products";
import { ProductPrice } from "./product-price";
import { StockRibbon } from "./stock-ribbon";

export function ProductCard({ product, children }: { product: Product; children?: React.ReactNode }) {
  const unavailable = productIsUnavailable(product);
  const media = (
    <div className={children ? "relative aspect-[4/5] overflow-hidden rounded-lg bg-peach" : "relative aspect-[2/3] overflow-hidden bg-cream"}>
      <Image
        src={product.image}
        alt={product.name}
        fill
        draggable={false}
        sizes="(min-width: 1280px) 280px, (min-width: 1024px) 22vw, (min-width: 768px) 30vw, 44vw"
        className={children ? "object-cover object-top motion-safe:transition-transform motion-safe:duration-500 group-hover:scale-[1.03]" : "object-contain"}
      />
      {unavailable && <StockRibbon />}
    </div>
  );
  const details = (
    <div className={children ? "pt-3" : "flex flex-col pt-2 text-left"}>
      <h2 className="line-clamp-2 break-words text-base leading-snug text-foreground group-hover:text-olive sm:text-lg">{product.name}</h2>
      <ProductPrice price={product.price} averageRating={product.averageRating} reviewCount={product.reviewCount} originalPrice={product.originalPrice} discountPercentage={product.discountPercentage} demoDiscount={product.demoDiscount} align="start" />
    </div>
  );

  return (
    <article className={children ? "wishlist-card relative flex h-full min-w-0 flex-col gap-3" : "relative h-full min-w-0"}>
      <Link href={`/products/${product.slug}`} className="group block">
        {media}
        {details}
      </Link>
      {children ?? <WishlistHeart id={product.id} name={product.name}
        className="absolute right-2 top-2 z-10 sm:right-3 sm:top-3" />}
    </article>
  );
}
