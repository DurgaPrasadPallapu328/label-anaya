import { getUsersApiBaseUrl } from "@/backend-api/endpoints";
import { sameOrigin, sessionCookieName } from "@/lib/auth/proxy";
import { uuid, messages } from "@/lib/wishlist-api";

async function handle(request: Request, context: { params: Promise<{ parts?: string[] }> }) {
  const { parts = [] } = await context.params;
  const { method } = request;
  const headers = new Headers({ "Cache-Control": "private, no-store", Vary: "Cookie" });
  const fail = (status: number) => Response.json({ error: messages[status] || "Unable to update wishlist." }, { status, headers });
  if (method !== "GET" && !sameOrigin(request)) return fail(403);
  const key = sessionCookieName() + "=";
  const token = request.headers.get("cookie")?.split(";").map(s => s.trim()).find(s => s.startsWith(key))?.slice(key.length);
  if (!token || !/^[a-f0-9]{64}$/i.test(token)) return fail(401);
  const part = parts[0];
  if (parts.length && !(parts.length === 1 && ((method === "POST" && part === "merge")
    || (method === "DELETE" && uuid.test(part))))) return fail(400);
  let body;
  if (method === "POST") {
    if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return fail(400);
    const data = await request.json().catch(() => null);
    const valid = (id: unknown) => typeof id === "string" && uuid.test(id);
    if (part) {
      if (!Array.isArray(data?.productIds) || data.productIds.length > 500 || !data.productIds.every(valid)) return fail(400);
      body = JSON.stringify({ productIds: data.productIds });
    } else {
      if (!valid(data?.productId)) return fail(400);
      body = JSON.stringify({ productId: data.productId });
    }
  }
  try {
    const response = await fetch(getUsersApiBaseUrl() + "/wishlist" + (part ? "/" + part : ""), {
      method, body, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(30000),
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    });
    if (!response.ok) return fail(response.status);
    if (response.status === 204) return new Response(null, { status: 204, headers });
    return Response.json(await response.json(), { status: response.status, headers });
  } catch { return fail(503); }
}
export { handle as GET, handle as POST, handle as DELETE };
