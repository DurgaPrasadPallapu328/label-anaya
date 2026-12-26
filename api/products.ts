import type { Product } from "@/lib/products";
import { records, request, required } from "./request";

function optional(value: unknown) {
  return typeof value === "string" ? value.trim() : undefined;
}

export function parseProducts(body: unknown): Product[] {
  return records(body).filter(item => item.isActive === true).map(item => {
    const name = required(item.name);
    const price = item.sellingPricePaise;
    if (typeof price !== "number" || !Number.isSafeInteger(price) || price < 0) {
      throw new Error("Invalid selling price");
    }

    const images = records({ data: item.images ?? [] })
      .filter(image => typeof image.url === "string" &&
        image.url.startsWith("https://res.cloudinary.com/a0xviobv/image/upload/"))
      .sort((a, b) => Number(a.sortOrder) - Number(b.sortOrder))
      .map(image => {
        const label = (optional(image.role) || "Product image").replaceAll("_", " ");
        return { id: required(image.id), src: required(image.url), label, alt: name + " " + label };
      });

    const sizes = records({ data: item.variants ?? [] }).map(variant => {
      const stock = variant.stockQuantity;
      const maxQuantity = typeof stock === "number" && Number.isSafeInteger(stock) && stock >= 0
        ? stock : stock === null && item.availability !== "made_to_order" ? 0 : undefined;
      return {
        variantId: required(variant.id),
        size: required(variant.size),
        enabled: variant.isActive === true && maxQuantity !== 0 && !["out_of_stock", "unavailable"].includes(String(item.availability)),
        maxQuantity,
      };
    });

    return {
      id: required(item.id), slug: required(item.slug), name,
      categoryName: required(item.categoryName), categorySlug: required(item.categorySlug),
      ...(typeof item.averageRating === "number" && item.averageRating >= 1 && item.averageRating <= 5 &&
        typeof item.reviewCount === "number" && Number.isSafeInteger(item.reviewCount) && item.reviewCount > 0
        ? { averageRating: item.averageRating, reviewCount: item.reviewCount } : {}),
      price: price / 100, sizes, images,
      availability: optional(item.availability),
      available: !["out_of_stock", "unavailable"].includes(String(item.availability)),
      image: images[0]?.src ?? "/images/product-placeholder.svg",
      description: optional(item.description), fabric: optional(item.fabric),
      careInstructions: optional(item.careInstructions), fit: optional(item.fit),
      neckline: optional(item.neckline), sleeve: optional(item.sleeve),
      garmentLength: optional(item.garmentLength),
    };
  });
}

export function getProducts() {
  return request("products", parseProducts);
}
