import { formatCartMoney } from "@/lib/cart/domain";

export function DiscountLabel({ original, percentage, unit, quantity = 1 }: {
  original?: number; percentage?: number; unit: number | null; quantity?: number;
}) {
  if (!original || !Number.isSafeInteger(original) || !percentage || !Number.isInteger(percentage)
    || percentage < 1 || percentage > 99 || unit === null || original <= unit) return null;
  return <span className="flex flex-wrap items-center gap-2 text-xs">
    <del className="text-stone-500"><span className="sr-only">Original price </span>{formatCartMoney(original * quantity)}</del>
    <span className="font-semibold text-[#6a2438]">{percentage}% OFF</span>
  </span>;
}
