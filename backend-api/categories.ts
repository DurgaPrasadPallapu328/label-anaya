import type { Category } from "@/lib/categories";
import { records, request, required } from "./request";

export function getCategories() {
  return request("categories", body => records(body).map((item): Category => ({
    id: required(item.id),
    name: required(item.name),
    slug: required(item.slug),
    image: required(item.image),
  })));
}
