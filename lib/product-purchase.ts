import type { Product } from "./products";
import { MAX_CART_QUANTITY, type CartProduct } from "./cart/domain";

export function preparePurchase(product: Product, size: string, quantity: number): CartProduct {
  const options = product.sizes ?? [];
  if (product.available === false) throw new Error("This product is currently unavailable.");
  const option = options.find((option) => option.size === size && option.enabled);
  if (options.length && !option) throw new Error("Please choose an available size.");
  const limit = Math.min(MAX_CART_QUANTITY, option?.maxQuantity ?? MAX_CART_QUANTITY);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > limit) throw new Error(`Choose a whole-number quantity from 1 to ${limit}.`);
  return {
    productId: product.id,
    variantId: option?.variantId ?? null,
    name: product.name,
    slug: product.slug,
    size: options.length ? size : null,
    ...(product.originalPrice && product.discountPercentage ? {
      originalPricePaise: Math.round(product.originalPrice * 100), discountPercentage: product.discountPercentage,
    } : {}),
    unitPriceMinor: Math.round(product.price * 100),
    currency: "INR",
    imageUrl: product.images?.[0]?.src ?? product.image,
    availability: { status: "available", ...(option?.maxQuantity !== undefined ? { maxQuantity: option.maxQuantity, stockQuantity: option.maxQuantity } : {}) },
  };
}
