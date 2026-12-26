import { handleCommerce } from "@/lib/checkout/proxy";
import { orderUuid } from "@/lib/checkout/payment-contract";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!orderUuid.test(id)) return Response.json({ error: "Invalid order ID." }, { status: 400 });
  return handleCommerce(request, `orders/${id}/cancel`);
}
