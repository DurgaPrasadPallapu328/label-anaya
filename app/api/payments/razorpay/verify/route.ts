import { handleCommerce } from "@/lib/checkout/proxy";

export const POST = (request: Request) => handleCommerce(request, "payments/razorpay/verify");
