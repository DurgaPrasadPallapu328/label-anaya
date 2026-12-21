import { getProducts } from "@/api/products";

export async function GET() {
  const result = await getProducts();
  return Response.json(result, { status: result.success ? 200 : 503 });
}
