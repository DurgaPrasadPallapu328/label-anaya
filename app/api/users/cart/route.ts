import { handleCart } from "@/lib/cart/proxy";
export const GET = (request: Request) => handleCart(request);
export const DELETE = (request: Request) => handleCart(request);
