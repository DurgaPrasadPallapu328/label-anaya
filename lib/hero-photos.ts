import type { Product, ProductImage } from "./products";

export function heroPhotos(product: Pick<Product, "images" | "image" | "name">) {
  const photos = [...new Map(product.images?.filter(photo => photo.src).map(photo => [photo.src, photo])).values()];
  if (!photos.some(photo => photo.src === product.image) && product.image && !product.image.includes("product-placeholder")) {
    photos.unshift({ id: "primary", src: product.image, alt: product.name, label: "primary" });
  }
  if (!photos.length) return null;
  function take(pattern: RegExp): ProductImage | undefined {
    const index = photos.findIndex(photo => pattern.test(photo.label));
    return index === -1 ? undefined : photos.splice(index, 1)[0];
  }
  const front = take(/front/i) ?? photos.shift()!;
  const rear = take(/back|rear/i);
  const detail = take(/neckline|detail|close/i) ?? take(/side/i) ?? photos.shift() ?? front;
  const back = rear ?? photos.shift() ?? front;
  return { front, detail, back };
}
