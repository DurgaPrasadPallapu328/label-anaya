export type ProductSize = string;
export interface ProductImage { id: string; src: string; alt: string; label: string }
export interface ProductSizeOption { variantId: string; size: ProductSize; enabled: boolean; maxQuantity?: number }

export interface Product {
  id: string;
  name: string;
  slug: string;
  categoryName: string;
  averageRating?: number;
  reviewCount?: number;
  description?: string;
  fabric?: string;
  careInstructions?: string;
  fit?: string;
  neckline?: string;
  sleeve?: string;
  garmentLength?: string;
  categorySlug: string;
  price: number;
  available?: boolean;
  availability?: string;
  /** Optional genuine original price in INR; price remains the selling price. */
  originalPrice?: number;
  discountPercentage?: number;
  demoDiscount?: boolean;
  image: string;
  images?: readonly ProductImage[];
  sizes?: readonly ProductSizeOption[];
}

export function productIsUnavailable(product: Pick<Product, "available" | "availability" | "sizes">) {
  if (product.available === false) return true;
  if (product.availability === "out_of_stock" || product.availability === "unavailable") return true;
  return !!product.sizes?.length && product.sizes.every(option => !option.enabled || option.maxQuantity === 0);
}
