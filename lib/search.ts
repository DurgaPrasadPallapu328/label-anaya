import type { Product } from "./products";

export type Suggestion = Pick<Product, "id" | "slug" | "name" | "price" | "image"> & {
  unavailable: boolean;
};

export function normalizeSearch(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}
