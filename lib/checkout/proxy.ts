import { validBuyNow, validBagSelection } from "./buy-now";
import { getUsersApiBaseUrl } from "@/backend-api/endpoints";
import { orderUuid, paymentFields, previewPattern, gatewayOrder } from "./payment-contract";
import { sameOrigin, sessionCookieName } from "@/lib/auth/proxy";

// Checkout and orders share the auth service's origin, but never expose its
// bearer token to browser JavaScript.
export async function handleCommerce(request: Request, resource: "payments/razorpay/release" | "payments/razorpay/order" | "payments/razorpay/verify" | "checkout/preview" | "orders" | `orders/${string}`, fetcher: typeof fetch = fetch) {
  const method = request.method;
  const headers = new Headers({ "Cache-Control": "private, no-store", Vary: "Cookie", "Referrer-Policy": "no-referrer" });
  const respond = (body: unknown, status: number) => Response.json(body, { status, headers });
  if (method !== "GET" && !sameOrigin(request)) return respond({ error: "Request origin is not allowed." }, 403);
  const cookieName = sessionCookieName();
  const token = request.headers.get("cookie")?.split(";").map(part => part.trim()).find(part => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  if (!token || !/^[a-f0-9]{64}$/i.test(token)) return respond({ error: "Please sign in again." }, 401);
  const cancel = resource.endsWith("/cancel");
  const write = resource.startsWith("payments/") || resource === "checkout/preview" || cancel;
  if (method !== (write ? "POST" : "GET")) return respond({ error: "Method not allowed." }, 405);
  let body: string | undefined;
  if (method === "POST") {
    if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return respond({ error: "Send a JSON request." }, 400);
    try {
      const raw = await request.text();
      if (raw.length > 4096) return respond({ error: "Request is too large." }, 413);
      const input: unknown = JSON.parse(raw);
      if (!input || typeof input !== "object") return respond({ error: "Invalid request." }, 400);
      const row = input as Record<string, unknown>;
      if (resource === "payments/razorpay/release") {
        if (typeof row.orderId !== "string" || !/^order_[A-Za-z0-9]+$/.test(row.orderId))
          return respond({ error: "Invalid payment order." }, 400);
        body = JSON.stringify({ orderId: row.orderId });
      } else if (resource === "payments/razorpay/verify") {
        const fields = paymentFields(row);
        if (!fields) return respond({ code: "INVALID_PAYMENT", error: "Invalid payment response." }, 400);
        body = JSON.stringify(fields);
      } else if (cancel) {
        const { reason, expectedRevision } = row;
        if (typeof reason !== "string" || !reason.trim() || reason.trim().length > 500 || reason.includes("\0") ||
          (expectedRevision !== undefined && (typeof expectedRevision !== "number" || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0)))
          return respond({ error: "Provide a cancellation reason of 1 to 500 characters." }, 400);
        body = JSON.stringify({ reason: reason.trim(), expectedRevision });
      } else {
        const { addressId, previewId, buyNow, cartItemIds } = row;
        if (cartItemIds !== undefined && (buyNow !== undefined || !validBagSelection(cartItemIds)))
          return respond({ error: "Select valid bag items." }, 400);
        if (buyNow !== undefined && !validBuyNow(buyNow))
          return respond({ error: "Invalid Buy Now selection." }, 400);
        if (typeof addressId !== "string" || !orderUuid.test(addressId))
          return respond({ code: "INVALID_ADDRESS_ID", error: "Select a valid delivery address." }, 400);
        if (resource === "payments/razorpay/order") {
          if (typeof previewId !== "string" || !previewPattern.test(previewId))
            return respond({ code: "INVALID_PREVIEW", error: "Refresh the checkout preview." }, 400);
          body = JSON.stringify({ addressId, previewId, buyNow, cartItemIds });
        } else body = JSON.stringify({ addressId, buyNow, cartItemIds });
      }
    } catch { return respond({ error: "Invalid JSON request." }, 400); }
  }
  const base = getUsersApiBaseUrl().replace(/\/users$/, "");
  let query = "";
  if (resource === "orders" && method === "GET") {
    const params = new URL(request.url).searchParams;
    const page = params.get("page") ?? "1";
    const limit = params.get("limit") ?? "10";
    let invalidKey = false;
    params.forEach((_value, key) => { if (key !== "page" && key !== "limit") invalidKey = true; });
    if (invalidKey || !/^[1-9]\d{0,6}$/.test(page) || !/^[1-9]\d{0,2}$/.test(limit) || Number(limit) > 100)
      return respond({ error: "Choose a valid orders page." }, 400);
    query = `?page=${page}&limit=${limit}`;
  }
  try {
    const upstream = await fetcher(`${base}/${resource}${query}`, { method, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(90_000),
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" }, body });
    const payload = await upstream.json().catch(() => null);
    if (upstream.status === 401) headers.set("Set-Cookie", `${cookieName}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`);
    if (!upstream.ok) return respond({ state: typeof payload?.state === "string" ? payload.state : undefined, error: typeof payload?.message === "string" ? payload.message : typeof payload?.error === "string" ? payload.error : typeof payload?.error?.message === "string" ? payload.error.message : "Unable to complete this request. Please try again.", code: typeof payload?.code === "string" ? payload.code : typeof payload?.error?.code === "string" ? payload.error.code : undefined }, upstream.status);
    const invalid = () => respond({ error: "Unable to confirm the payment response." }, 502);
    if (resource === "payments/razorpay/order") {
      const order = gatewayOrder(payload);
      return upstream.status === 200 && order ? respond(order, 200) : invalid();
    }
    if (resource === "payments/razorpay/verify") {
      if (upstream.status === 202 && payload?.state === "awaiting_capture") return respond({ state: "awaiting_capture" }, 202);
      if (upstream.status !== 200 || payload?.state !== "paid" || !orderUuid.test(payload?.order?.id)) return invalid();
      const { id, orderNumber, createdAt, fulfillmentStatus, paymentStatus, paymentMethod, totalPaise, currency, addressId } = payload.order;
      return respond({ state: "paid", order: { id, orderNumber, createdAt, fulfillmentStatus, paymentStatus, paymentMethod, totalPaise, currency, addressId } }, 200);
    }
    return respond(payload, upstream.status);
  } catch { return respond({ error: "Unable to reach the order service. Check your connection and try again." }, 503); }
}
