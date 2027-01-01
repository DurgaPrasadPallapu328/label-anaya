import { formatCartMoney } from "@/lib/cart/domain";

interface ProductPriceProps {
  price: number;
  averageRating?: number;
  reviewCount?: number;
  originalPrice?: number;
  discountPercentage?: number;
  demoDiscount?: boolean;
  variant?: "card" | "details";
  align?: "center" | "start";
}

function Rating({ value, count, details }: { value: number; count: number; details: boolean }) {
  const stars = (
    <svg viewBox="0 0 100 20" className="block h-full w-full" fill="currentColor">
      {[0, 20, 40, 60, 80].map(x => (
        <path key={x} transform={`translate(${x} 0)`} d="M10 1 12.8 6.8 19.3 7.7 14.6 12.3 15.7 18.7 10 15.7 4.3 18.7 5.4 12.3 .7 7.7 7.2 6.8Z" />
      ))}
    </svg>
  );
  const label = `${count} ${count === 1 ? "review" : "reviews"}`;
  const content = <>
    <span aria-hidden="true" className={`relative inline-block shrink-0 text-stone-300 ${details ? "h-4 w-20 sm:h-5 sm:w-25" : "h-2.5 w-12.5 sm:h-3.5 sm:w-17.5"}`}>
      {stars}
      <span className="absolute inset-0 text-amber-600" style={{ clipPath: `inset(0 ${100 - value * 20}% 0 0)` }}>{stars}</span>
    </span>
    <span className="font-semibold text-olive">{value.toFixed(1)}<span className="sr-only"> out of 5, </span></span>
    <span className="text-muted">{details ? label : <>({count})<span className="sr-only"> reviews</span></>}</span>
  </>;
  return details
    ? <a href="#reviews" className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm hover:underline">{content}</a>
    : <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs sm:text-sm">{content}</span>;
}

export function ProductPrice({ price, averageRating, reviewCount, originalPrice, discountPercentage: percentage, demoDiscount = false, variant = "card", align = "center" }: ProductPriceProps) {
  const discounted = originalPrice !== undefined
    && Number.isFinite(originalPrice) && originalPrice > 0 && originalPrice > price;
  const discountPercentage = discounted
    ? percentage ?? Math.round(((originalPrice - price) / originalPrice) * 100)
    : null;

  return (
    <p className={`flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 ${variant === "card" ? `mt-0.5 ${align === "start" ? "justify-start" : "justify-center"}` : "mt-5"}`}>
      <span className={`whitespace-nowrap ${variant === "card" ? "text-base font-normal text-foreground sm:text-lg" : "text-2xl font-bold text-olive"}`}>
        <span className="sr-only">Selling price: </span>{formatCartMoney(Math.round(price * 100))}
      </span>
      {averageRating && reviewCount ? <Rating value={averageRating} count={reviewCount} details={variant === "details"} /> : null}
      {discounted && (
        <>
          <span className={`whitespace-nowrap text-stone-500 ${variant === "card" ? "text-xs sm:text-sm" : "text-base"}`}>
            <span className="sr-only">Original price: </span><del>{formatCartMoney(Math.round(originalPrice * 100))}</del>
          </span>
          <span className={`whitespace-nowrap font-medium text-[#6a2438] ${variant === "card" ? "text-xs sm:text-sm" : "text-sm"}`}>
            {discountPercentage}% OFF
          </span>
        </>
      )}
      {discounted && demoDiscount && <span className="basis-full text-xs font-normal text-muted">Demo pricing · preview only</span>}
    </p>
  );
}
