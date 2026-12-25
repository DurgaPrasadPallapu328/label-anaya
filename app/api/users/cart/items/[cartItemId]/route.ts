import { handleCart } from "@/lib/cart/proxy";
type Context = { params: Promise<{ cartItemId: string }> };
async function run(request: Request, context: Context) {
  const { cartItemId } = await context.params;
  if (!/^[a-zA-Z0-9-]{1,100}$/.test(cartItemId)) return Response.json({ error: "Cart item not found." }, { status: 404 });
  return handleCart(request, `/items/${encodeURIComponent(cartItemId)}`);
}
export const PATCH = run;
export const DELETE = run;
