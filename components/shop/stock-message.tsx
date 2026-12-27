export function StockMessage({ stock, size }: { stock?: number | null; size?: string | null }) {
  if (stock == null || stock <= 0) return null;
  const color = stock <= 5 ? "text-red-800" : stock <= 10 ? "text-amber-800" : "text-green-800";
  return <p role="status" className={`text-sm ${color}`}>
    {stock <= 5 ? `Hurry! Only ${stock} left` : stock <= 10 ? `Only ${stock} left in stock` : `${stock} in stock`}
    {size && ` for size ${size}`}
  </p>;
}
