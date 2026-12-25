import { getUsersApiBaseUrl } from "@/api/endpoints";
import { sameOrigin, sessionCookieName } from "@/lib/auth/proxy";

// Checkout and orders share the auth service's origin, but never expose its
// bearer token to browser JavaScript.
export async function handleCommerce(request: Request, resource: "checkout/preview" | "orders" | `orders/${string}`, fetcher: typeof fetch = fetch) {
  const method = request.method;
  const headers = new Headers({ "Cache-Control": "private, no-store", Vary: "Cookie", "Referrer-Policy": "no-referrer" });
  const respond = (body: unknown, status: number) => Response.json(body, { status, headers });
  if (method !== "GET" && !sameOrigin(request)) return respond({ error: "Request origin is not allowed." }, 403);
  const cookieName = sessionCookieName();
  const token = request.headers.get("cookie")?.split(";").map(part => part.trim()).find(part => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  if (!token || !/^[a-f0-9]{64}$/i.test(token)) return respond({ error: "Please sign in again." }, 401);
  if (resource === "checkout/preview" && method !== "POST" || resource === "orders" && !["GET", "POST"].includes(method) || resource.startsWith("orders/") && method !== "GET") return respond({ error: "Method not allowed." }, 405);
  let body: string | undefined;
  if (method === "POST") {
    if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return respond({ error: "Send a JSON request." }, 400);
    try {
      const raw = await request.text();
      if (raw.length > 4096) return respond({ error: "Request is too large." }, 413);
      const input: unknown = JSON.parse(raw);
      if (!input || typeof input !== "object") return respond({ error: "Invalid request." }, 400);
      const row = input as Record<string, unknown>;
      if (typeof row.addressId !== "string" || !/^[a-zA-Z0-9-]{1,100}$/.test(row.addressId)) return respond({ error: "Select a delivery address." }, 400);
      if (resource === "orders") {
        if (typeof row.previewId !== "string" || !/^[a-zA-Z0-9-]{1,100}$/.test(row.previewId) || row.paymentMethod !== "dummy_online") return respond({ error: "Refresh the checkout preview and try again." }, 400);
        body = JSON.stringify({ addressId: row.addressId, previewId: row.previewId, paymentMethod: "dummy_online" });
      } else body = JSON.stringify({ addressId: row.addressId });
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
    if (!upstream.ok) return respond({ error: typeof payload?.message === "string" ? payload.message : typeof payload?.error === "string" ? payload.error : typeof payload?.error?.message === "string" ? payload.error.message : "Unable to complete this request. Please try again.", code: typeof payload?.code === "string" ? payload.code : typeof payload?.error?.code === "string" ? payload.error.code : undefined }, upstream.status);
    return respond(payload, upstream.status);
  } catch { return respond({ error: "Unable to reach the order service. Check your connection and try again." }, 503); }
}
