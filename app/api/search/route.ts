import { getProducts } from "@/backend-api/products";
import { productIsUnavailable } from "@/lib/products";
import { normalizeSearch, type Suggestion } from "@/lib/search";

export async function GET(request: Request) {
  const query = normalizeSearch(new URL(request.url).searchParams.get("q") ?? "");
  const result = await getProducts();
  if (!result.success) return Response.json(result, { status: 503 });

  const data = result.data
    .filter(product => normalizeSearch(product.name).includes(query))
    .map((product): Suggestion => ({
      id: product.id,
      slug: product.slug,
      name: product.name,
      image: product.image,
      price: product.price,
      unavailable: productIsUnavailable(product),
    }));
  return Response.json({ success: true, data });
}
