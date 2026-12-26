import { formatCartMoney } from "@/lib/cart/domain";

interface ProductPriceProps {
  price: number;
  originalPrice?: number;
  demoDiscount?: boolean;
  variant?: "card" | "details";
  align?: "center" | "start";
}

export function ProductPrice({ price, originalPrice, demoDiscount = false, variant = "card", align = "center" }: ProductPriceProps) {
  const discounted = originalPrice !== undefined
    && Number.isFinite(originalPrice) && originalPrice > 0 && originalPrice > price;
  const discountPercentage = discounted
    ? Math.round(((originalPrice - price) / originalPrice) * 100)
    : null;

  return (
    <p className={`flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 ${variant === "card" ? `mt-0.5 ${align === "start" ? "justify-start" : "justify-center"}` : "mt-5"}`}>
      <span className={`whitespace-nowrap ${variant === "card" ? "text-base font-normal text-foreground sm:text-lg" : "text-2xl font-bold text-olive"}`}>
        <span className="sr-only">Selling price: </span>{formatCartMoney(Math.round(price * 100))}
      </span>
      {discounted && (
        <>
          <span className={`whitespace-nowrap text-stone-500 ${variant === "card" ? "text-xs sm:text-sm" : "text-base"}`}>
            <span className="sr-only">Original price: </span><del>{formatCartMoney(originalPrice * 100)}</del>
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
