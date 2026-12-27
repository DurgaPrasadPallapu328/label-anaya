import { AuthError } from "@/lib/auth/client";
import type { CartProduct } from "./domain";

export type BackendCart = {
  items: { id: string; adjustedFrom?: number; quantity: number; product: CartProduct; lineTotalPaise: number; needsAttention: boolean }[];
  itemCount: number;
  subtotalPaise: number;
  currency: "INR";
};

async function call(path: string, method: string, body?: unknown): Promise<BackendCart> {
  let response: Response;
  try {
    response = await fetch(`/api/users/cart${path}`, { method, credentials: "same-origin", cache: "no-store",
      headers: { "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(95_000) });
  } catch { throw new AuthError("Unable to reach the cart service. Check your connection and try again.", 0); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new Event("label-anaya:session-expired"));
    throw new AuthError(typeof data.error === "string" ? data.error : "Unable to update your cart. Please try again.", response.status);
  }
  if (!Array.isArray(data.items) || !Number.isSafeInteger(data.itemCount) || !Number.isSafeInteger(data.subtotalPaise) || data.currency !== "INR")
    throw new AuthError("Unable to read your cart. Please try again.", 502);
  return data as BackendCart;
}

export const cartService = {
  async fetchCart() {
    const cart = await call("", "GET");
    const needsReduction = cart.items.some(line => {
      const limit = line.product.availability?.maxQuantity;
      return limit != null && limit > 0 && line.quantity > limit;
    });
    return needsReduction ? call("/sync", "POST", {}) : cart;
  },
  addToCart: (productId: string, variantId: string | null, quantity: number) => call("/items", "POST", { productId, variantId, quantity }),
  updateQuantity: (id: string, quantity: number) => call(`/items/${encodeURIComponent(id)}`, "PATCH", { quantity }),
  removeFromCart: (id: string) => call(`/items/${encodeURIComponent(id)}`, "DELETE"),
  clearCart: () => call("", "DELETE"),
  mergeGuestCart: (items: { productId: string; variantId: string | null; quantity: number }[]) => call("/merge", "POST", { items }),
};
