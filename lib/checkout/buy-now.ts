import { orderUuid } from "./payment-contract";
import type { CartProduct } from "@/lib/cart/domain";

export type BuyNow = { requestId: string; productId: string; variantId: string | null; quantity: number };

export function validBuyNow(input: unknown): input is BuyNow {
  if (!input || typeof input !== "object" || Object.keys(input).length !== 4) return false;
  const { requestId, productId, variantId, quantity } = input as BuyNow;
  return typeof requestId === "string" && orderUuid.test(requestId) &&
    typeof productId === "string" && orderUuid.test(productId) &&
    (variantId === null || (typeof variantId === "string" && orderUuid.test(variantId))) &&
    Number.isInteger(quantity) && quantity >= 1 && quantity <= 99;
}

export function validBagSelection(ids: unknown): ids is string[] {
  return Array.isArray(ids) && ids.length > 0 && ids.length <= 100 &&
    new Set(ids).size === ids.length && ids.every(id => typeof id === "string" && orderUuid.test(id));
}

export function bagPath(ids?: string[]) {
  return "/checkout?source=bag" + (ids ? "&items=" + ids.join(",") : "");
}

export function checkoutPath(selection: BuyNow) {
  const { requestId, productId, variantId, quantity } = selection;
  return "/checkout?" + new URLSearchParams({
    source: "buy-now", requestId, productId, variantId: variantId ?? "", quantity: String(quantity),
  });
}

export function buyNowPath(product: CartProduct, quantity: number, signedIn: boolean) {
  const selection = { requestId: crypto.randomUUID(), productId: product.productId, variantId: product.variantId ?? null, quantity };
  if (!validBuyNow(selection)) throw new Error("Please refresh the product and try again.");
  const path = checkoutPath(selection);
  return signedIn ? path : "/login?returnTo=" + encodeURIComponent(path);
}
