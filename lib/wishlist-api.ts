export const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;

export type SavedProduct = {
  productId: string; name: string; slug: string; addedAt: string;
  originalPricePaise?: number; discountPercentage?: number;
  imageUrl: string | null; sellingPricePaise: number; availability: string;
  originalPricePaise?: number;
  variants: { id: string; size: string; stockQuantity: number | null }[];
};

export const messages: Record<number, string> = {
  400: "Check the selected product and try again.",
  401: "Please sign in again to access your wishlist.",
  404: "This product is no longer available.",
  409: "Availability changed. Please check your selection.",
};

export async function wishlistRequest(method: string, path = "", body?: object) {
  const response = await fetch("/api/users/wishlist" + path, {
    method, credentials: "same-origin", cache: "no-store", signal: AbortSignal.timeout(35000),
    headers: { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new WishlistError(messages[response.status] || "Wishlist unavailable. Please try again.");
  if (response.status === 204 && method === "DELETE") return;
  const data = await response.json();
  if (method === "GET" && Array.isArray(data.productIds) && data.productIds.every((id: string) => uuid.test(id))
    && Array.isArray(data.items) && data.items.every((p: SavedProduct) => p && uuid.test(p.productId)
      && typeof p.name === "string" && typeof p.slug === "string" && typeof p.addedAt === "string"
      && Number.isSafeInteger(p.sellingPricePaise) && Array.isArray(p.variants)
      && p.variants.every(v => uuid.test(v.id) && typeof v.size === "string"))) return data;
  if (method === "POST" && (path === "/merge"
    ? Number.isInteger(data.addedCount) && Array.isArray(data.skippedProductIds)
    : typeof data.added === "boolean" && data.productId === (body as {productId:string}).productId)) return data;
  throw new WishlistError("Could not confirm your wishlist. Please refresh it.");
}

export class WishlistError extends Error {
  constructor(message: string) { super(message); Object.setPrototypeOf(this, WishlistError.prototype); }
}
