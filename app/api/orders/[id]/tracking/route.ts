import { handleCommerce } from "@/lib/checkout/proxy";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) {
    return Response.json({ error: "Invalid order ID." }, { status: 400 });
  }
  return handleCommerce(request, `orders/${id}/tracking`);
}
