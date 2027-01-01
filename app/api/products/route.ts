import { getProducts } from "@/backend-api/products";
import { connection } from "next/server";

export async function GET() {
  await connection();
  const result = await getProducts();
  return Response.json(result, {
    status: result.success ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
