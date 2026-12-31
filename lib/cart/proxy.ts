import { getUsersApiBaseUrl } from "@/backend-api/endpoints";
import { sameOrigin, sessionCookieName } from "@/lib/auth/proxy";

export async function handleCart(request: Request, suffix = "", method = request.method, fetcher: typeof fetch = fetch) {
  const headers = new Headers({ "Cache-Control": "private, no-store", Vary: "Cookie" });
  const respond = (body: unknown, status: number) => Response.json(body, { status, headers });
  if (method !== "GET" && !sameOrigin(request)) return respond({ error: "Request origin is not allowed." }, 403);
  const cookieName = sessionCookieName();
  const token = request.headers.get("cookie")?.split(";").map(part => part.trim()).find(part => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  if (!token || !/^[a-f0-9]{64}$/i.test(token)) return respond({ error: "Please sign in again." }, 401);
  let body: string | undefined;
  if (method === "POST" || method === "PATCH") {
    if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return respond({ error: "Send a JSON request." }, 400);
    try {
      const raw = await request.text();
      if (raw.length > 16_384) return respond({ error: "Request is too large." }, 413);
      const input: unknown = JSON.parse(raw);
      const validLine = (value: unknown) => {
        if (!value || typeof value !== "object") return false;
        const line = value as Record<string, unknown>;
        return typeof line.productId === "string" && line.productId.length > 0 && line.productId.length < 500
          && (line.variantId === null || typeof line.variantId === "string" && line.variantId.length > 0 && line.variantId.length < 500)
          && Number.isInteger(line.quantity) && Number(line.quantity) >= 1 && Number(line.quantity) <= 99;
      };
      if (suffix === "/sync" && method === "POST") {
        body = "{}";
      } else if (suffix === "/items" && method === "POST" && validLine(input)) {
        const line = input as { productId: string; variantId: string | null; quantity: number };
        body = JSON.stringify({ productId: line.productId, variantId: line.variantId, quantity: line.quantity });
      } else if (suffix === "/merge" && method === "POST" && input && typeof input === "object" && Array.isArray((input as { items?: unknown }).items)
        && (input as { items: unknown[] }).items.length <= 100 && (input as { items: unknown[] }).items.every(validLine)) {
        body = JSON.stringify({ items: (input as { items: { productId: string; variantId: string | null; quantity: number }[] }).items.map(line => ({ productId: line.productId, variantId: line.variantId, quantity: line.quantity })) });
      } else if (suffix.startsWith("/items/") && method === "PATCH" && input && typeof input === "object"
        && Number.isInteger((input as { quantity?: unknown }).quantity) && Number((input as { quantity: number }).quantity) >= 1 && Number((input as { quantity: number }).quantity) <= 99) {
        body = JSON.stringify({ quantity: (input as { quantity: number }).quantity });
      } else return respond({ error: "Check the cart details and quantity." }, 400);
    } catch { return respond({ error: "Invalid JSON request." }, 400); }
  }
  try {
    const upstream = await fetcher(`${getUsersApiBaseUrl()}/cart${suffix}`, {
      method, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(90_000),
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" }, body,
    });
    const payload = await upstream.json().catch(() => null);
    if (upstream.status === 401) headers.set("Set-Cookie", `${cookieName}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`);
    if (!upstream.ok) return respond({ error: typeof payload?.message === "string" ? payload.message : typeof payload?.error === "string" ? payload.error : "Unable to update your cart. Please try again." }, upstream.status);
    return respond(payload, upstream.status);
  } catch { return respond({ error: "Unable to reach the cart service. Check your connection and try again." }, 503); }
}
