import { getUsersApiBaseUrl } from "../../backend-api/endpoints";
import { safeAddress, validateAddressCreate, validateAddressPatch } from "./address";
import type { Address } from "./types";
import { sameOrigin, sessionCookieName } from "./proxy";

type Options = { fetch?: typeof fetch; production?: boolean };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function setup(request: Request, options: Options) {
  const production = options.production ?? process.env.NODE_ENV === "production";
  const cookieName = sessionCookieName(production);
  const headers = new Headers({ "Cache-Control": "private, no-store, max-age=0", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff", Vary: "Cookie" });
  const respond = (body: unknown, status: number) => Response.json(body, { status, headers });
  const empty = (status: number) => new Response(null, { status, headers });
  const clearCookie = () => headers.set("Set-Cookie", `${cookieName}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${production ? "; Secure" : ""}`);
  const cookie = request.headers.get("cookie")?.split(";").map(part => part.trim()).find(part => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  const token = cookie && /^[a-f0-9]{64}$/i.test(cookie) ? cookie : null;
  return { headers, respond, empty, clearCookie, token, fetch: options.fetch ?? fetch };
}

async function readJson(request: Request, respond: (body: unknown, status: number) => Response) {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return { error: respond({ error: "Send a JSON request." }, 400) };
  if (Number(request.headers.get("content-length")) > 8192) return { error: respond({ error: "Request is too large." }, 413) };
  try {
    const raw = await request.text();
    if (raw.length > 8192) return { error: respond({ error: "Request is too large." }, 413) };
    const input = JSON.parse(raw);
    if (!input || typeof input !== "object" || Array.isArray(input)) return { error: respond({ error: "Invalid request." }, 400) };
    return { input: input as Record<string, unknown> };
  } catch { return { error: respond({ error: "Invalid JSON request." }, 400) }; }
}

async function upstreamCall(fetcher: typeof fetch, token: string, path: string, method: string, body?: string) {
  return fetcher(`${getUsersApiBaseUrl()}${path}`, {
    method, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(90_000),
    headers: { Accept: "application/json", Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body } : {}),
  });
}

function mapFailure(upstream: Response, headers: Headers, respond: (body: unknown, status: number) => Response, clearCookie: () => void) {
  if (upstream.status === 401) { clearCookie(); return respond({ error: "Your session has expired. Please sign in again." }, 401); }
  const messages: Record<number, string> = {
    400: "Check your details.",
    403: "Account unavailable. Please contact support.",
    404: "Address not found.",
    429: "Too many requests. Please wait before trying again.",
    503: "This service is temporarily unavailable. Please try again later.",
  };
  const retry = upstream.headers.get("retry-after");
  if (upstream.status === 429) headers.set("Retry-After", retry && /^\d{1,5}$/.test(retry) ? retry : "60");
  return respond({ error: messages[upstream.status] ?? "Unable to complete this request. Please try again." }, upstream.status);
}

export async function handleAddressCollection(request: Request, options: Options = {}) {
  const ctx = setup(request, options);
  if (request.method !== "GET" && request.method !== "POST") { ctx.headers.set("Allow", "GET, POST"); return ctx.respond({ error: "Method not allowed." }, 405); }
  if (request.method === "POST" && !sameOrigin(request)) return ctx.respond({ error: "Request origin is not allowed." }, 403);
  if (!ctx.token) { ctx.clearCookie(); return ctx.respond({ error: "Please sign in again." }, 401); }
  let body: string | undefined;
  if (request.method === "POST") {
    const parsed = await readJson(request, ctx.respond);
    if (parsed.error) return parsed.error;
    const result = validateAddressCreate(parsed.input!);
    if (!result.data) return ctx.respond({ error: "Check the highlighted fields.", fields: result.errors }, 400);
    body = JSON.stringify(result.data);
  }
  try {
    const upstream = await upstreamCall(ctx.fetch, ctx.token, "/addresses", request.method, body);
    if (upstream.status === 401) return mapFailure(upstream, ctx.headers, ctx.respond, ctx.clearCookie);
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) return mapFailure(upstream, ctx.headers, ctx.respond, ctx.clearCookie);
    if (request.method === "GET") {
      if (!Array.isArray(payload?.addresses)) return ctx.respond({ error: "Invalid response from the account service." }, 502);
      const addresses = payload.addresses.map((item: unknown) => safeAddress(item));
      if (addresses.some((item: Address | null) => !item)) return ctx.respond({ error: "Invalid response from the account service." }, 502);
      return ctx.respond({ addresses: addresses.filter((item: Address | null): item is Address => item !== null) }, 200);
    }
    const address = safeAddress(payload?.address);
    if (!address) return ctx.respond({ error: "Invalid response from the account service." }, 502);
    return ctx.respond({ address }, 201);
  } catch { return ctx.respond({ error: "Unable to reach the account service. Check your connection and try again." }, 503); }
}

export async function handleAddressItem(request: Request, id: string, options: Options = {}) {
  const ctx = setup(request, options);
  if (!uuidPattern.test(id)) return ctx.respond({ error: "Invalid address ID." }, 400);
  if (!["GET", "PATCH", "DELETE"].includes(request.method)) { ctx.headers.set("Allow", "GET, PATCH, DELETE"); return ctx.respond({ error: "Method not allowed." }, 405); }
  if (request.method !== "GET" && !sameOrigin(request)) return ctx.respond({ error: "Request origin is not allowed." }, 403);
  if (!ctx.token) { ctx.clearCookie(); return ctx.respond({ error: "Please sign in again." }, 401); }
  let body: string | undefined;
  if (request.method === "PATCH") {
    const parsed = await readJson(request, ctx.respond);
    if (parsed.error) return parsed.error;
    const result = validateAddressPatch(parsed.input!);
    if (Object.keys(result.errors).length) return ctx.respond({ error: "Check the highlighted fields.", fields: result.errors }, 400);
    body = JSON.stringify(result.data);
  }
  try {
    const upstream = await upstreamCall(ctx.fetch, ctx.token, `/addresses/${id}`, request.method, body);
    if (upstream.status === 401) return mapFailure(upstream, ctx.headers, ctx.respond, ctx.clearCookie);
    if (request.method === "DELETE") {
      if (upstream.status === 204) return ctx.empty(204);
      await upstream.json().catch(() => null);
      return mapFailure(upstream, ctx.headers, ctx.respond, ctx.clearCookie);
    }
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) return mapFailure(upstream, ctx.headers, ctx.respond, ctx.clearCookie);
    const address = safeAddress(payload?.address);
    if (!address) return ctx.respond({ error: "Invalid response from the account service." }, 502);
    return ctx.respond({ address }, 200);
  } catch { return ctx.respond({ error: "Unable to reach the account service. Check your connection and try again." }, 503); }
}

export async function handleAddressDefault(request: Request, id: string, options: Options = {}) {
  const ctx = setup(request, options);
  if (!uuidPattern.test(id)) return ctx.respond({ error: "Invalid address ID." }, 400);
  if (request.method !== "PATCH") { ctx.headers.set("Allow", "PATCH"); return ctx.respond({ error: "Method not allowed." }, 405); }
  if (!sameOrigin(request)) return ctx.respond({ error: "Request origin is not allowed." }, 403);
  if (!ctx.token) { ctx.clearCookie(); return ctx.respond({ error: "Please sign in again." }, 401); }
  try {
    const upstream = await upstreamCall(ctx.fetch, ctx.token, `/addresses/${id}/default`, "PATCH");
    if (upstream.status === 401) return mapFailure(upstream, ctx.headers, ctx.respond, ctx.clearCookie);
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) return mapFailure(upstream, ctx.headers, ctx.respond, ctx.clearCookie);
    const address = safeAddress(payload?.address);
    if (!address) return ctx.respond({ error: "Invalid response from the account service." }, 502);
    return ctx.respond({ address }, 200);
  } catch { return ctx.respond({ error: "Unable to reach the account service. Check your connection and try again." }, 503); }
}
