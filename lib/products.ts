export type ProductSize = string;
export interface ProductImage { id: string; src: string; alt: string; label: string }
export interface ProductSizeOption { variantId: string; size: ProductSize; enabled: boolean; maxQuantity?: number }

export interface Product {
  id: string;
  name: string;
  slug: string;
  categoryName: string;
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
  demoDiscount?: boolean;
  image: string;
  images?: readonly ProductImage[];
  sizes?: readonly ProductSizeOption[];
}
