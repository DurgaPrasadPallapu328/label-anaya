import { productIsUnavailable, type Product } from "@/lib/products";
import { records, request, required } from "./request";

function optional(value: unknown) {
  return typeof value === "string" ? value.trim() : undefined;
}

export function parseProducts(body: unknown): Product[] {
  return records(body).map(item => {
    const name = required(item.name);
    const availability = item.isActive === true ? optional(item.availability) : "unavailable";
    const available = !["out_of_stock", "unavailable"].includes(availability ?? "");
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
        enabled: available && variant.isActive === true && maxQuantity !== 0,
        maxQuantity,
      };
    });

    return {
      id: required(item.id), slug: required(item.slug), name,
      categoryName: required(item.categoryName), categorySlug: required(item.categorySlug),
      ...(typeof item.averageRating === "number" && item.averageRating >= 1 && item.averageRating <= 5 &&
        typeof item.reviewCount === "number" && Number.isSafeInteger(item.reviewCount) && item.reviewCount > 0
        ? { averageRating: item.averageRating, reviewCount: item.reviewCount } : {}),
      ...(typeof item.originalPricePaise === "number" && Number.isSafeInteger(item.originalPricePaise) &&
        item.originalPricePaise > price && typeof item.discountPercentage === "number" &&
        Number.isInteger(item.discountPercentage) && item.discountPercentage > 0 && item.discountPercentage < 100
        ? { originalPrice: item.originalPricePaise / 100, discountPercentage: item.discountPercentage } : {}),
      price: price / 100, sizes, images,
      originalPrice: typeof item.originalPricePaise === "number" && Number.isSafeInteger(item.originalPricePaise)
        && item.originalPricePaise > price ? item.originalPricePaise / 100 : undefined,
      availability,
      available,
      image: images[0]?.src ?? "/images/product-placeholder.svg",
      description: optional(item.description), fabric: optional(item.fabric),
      careInstructions: optional(item.careInstructions), fit: optional(item.fit),
      neckline: optional(item.neckline), sleeve: optional(item.sleeve),
      garmentLength: optional(item.garmentLength),
    };
  }).sort((a, b) => Number(productIsUnavailable(a)) - Number(productIsUnavailable(b)));
}

export function getProducts() {
  return request("products", parseProducts);
}
