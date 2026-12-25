import { handleCart } from "@/lib/cart/proxy";
export const POST = (request: Request) => handleCart(request, "/merge");
