import { handleCommerce } from "@/lib/checkout/proxy";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  const { id } = await context.params;
  if (!/^[a-zA-Z0-9-]{1,100}$/.test(id)) return Response.json({ error: "Order not found." }, { status: 404 });
  return handleCommerce(request, `orders/${encodeURIComponent(id)}`);
}
