import Image from "next/image";
import Link from "next/link";
import { WishlistHeart } from "./wishlist-controls";
import { ProductShare } from "./product-share";
import { productIsUnavailable, type Product } from "@/lib/products";
import { StockRibbon } from "./stock-ribbon";

function cardDescription(product: Product) {
  const opening = product.description?.trim().split(/[.!?;](?:\s|$)/, 1)[0] ?? "";
  const [subject, detail] = opening.split(/\s+(?:paired with|with|in)\s+/i, 2);
  const features = [product.fabric, product.fit].filter(Boolean).join(" · ");
  for (const phrase of [opening, detail, features, subject]) {
    const text = phrase?.replace(/^(?:an?|the)\s+/i, "").trim();
    if (text && text.split(/\s+/).length <= 6 && text.length <= 40) {
      return text[0].toUpperCase() + text.slice(1);
    }
  }
  return product.fabric || product.categoryName;
}

export function ProductCard({ product, children, showShare }: { product: Product; children?: React.ReactNode; showShare?: boolean }) {
  const unavailable = productIsUnavailable(product);
  const discount = product.originalPrice && product.originalPrice > product.price
    ? Math.round((product.originalPrice - product.price) * 100 / product.originalPrice)
    : 0;
  const description = cardDescription(product);
  const media = (
    <div className="relative aspect-[5/7] overflow-hidden bg-cream">
      <Image
        src={product.image}
        alt={product.name}
        fill
        draggable={false}
        sizes="(min-width: 1280px) 420px, (min-width: 768px) 33vw, 48vw"
        className="object-cover object-top motion-safe:transition-transform motion-safe:duration-500 group-hover:scale-[1.03]"
      />
      {unavailable && <StockRibbon />}
      {!unavailable && discount > 0 && (
        <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-[#690b21] px-3 py-1 font-sans text-base font-bold tracking-wide whitespace-nowrap text-white sm:gap-4 sm:py-1.5 sm:text-xl lg:text-2xl">
          <span aria-hidden="true" className="h-0.5 max-w-16 flex-1 bg-[#e7be72]" />
          {discount}% OFF
          <span aria-hidden="true" className="h-0.5 max-w-16 flex-1 bg-[#e7be72]" />
        </span>
      )}
    </div>
  );
  const details = (
    <div className={children ? "pt-3 text-center" : "flex flex-col pt-2 text-center"}>
      <h2 title={product.name} className="truncate font-medium text-[15px] leading-snug text-foreground group-hover:text-olive sm:text-base lg:text-lg">{product.name}</h2>
      {description && <p className="mx-auto mt-1 w-3/4 truncate text-[13px] font-normal leading-snug text-stone-700 lg:text-sm">{description}</p>}
    </div>
  );

  return (
    <article className={children ? "wishlist-card relative flex h-full min-w-0 flex-col gap-3" : "relative h-full min-w-0"}>
      <Link href={`/products/${product.slug}`} className="group block">
        {media}
        {details}
      </Link>
      {children ?? <WishlistHeart id={product.id} name={product.name}
        className="absolute right-0 top-0 z-10 bg-transparent! shadow-none! hover:bg-white/80! sm:right-1 sm:top-1 [&:not([aria-pressed=true]):not(:hover)]:text-white [&>svg]:drop-shadow-md sm:[&>svg]:size-6" />}
      {showShare && <ProductShare name={product.name} slug={product.slug} overlay />}
    </article>
  );
}
