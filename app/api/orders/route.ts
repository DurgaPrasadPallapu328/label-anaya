import { handleCommerce } from "@/lib/checkout/proxy";
export const GET = (request: Request) => handleCommerce(request, "orders");
export const POST = (request: Request) => handleCommerce(request, "orders");
