import { getUsersApiBaseUrl } from "../../backend-api/endpoints";
import { validateProfilePatch } from "./profile";
import { safeCustomer, sameOrigin, sessionCookieName } from "./proxy";

export async function handleProfile(request: Request, options: { fetch?: typeof fetch; production?: boolean } = {}) {
  const production = options.production ?? process.env.NODE_ENV === "production";
  const cookieName = sessionCookieName(production);
  const headers = new Headers({ "Cache-Control": "private, no-store, max-age=0", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff", Vary: "Cookie" });
  const respond = (body: unknown, status: number) => Response.json(body, { status, headers });
  const clearCookie = () => headers.set("Set-Cookie", `${cookieName}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${production ? "; Secure" : ""}`);
  if (request.method !== "PATCH") { headers.set("Allow", "PATCH"); return respond({ error: "Method not allowed." }, 405); }
  if (!sameOrigin(request)) return respond({ error: "Request origin is not allowed." }, 403);
  const cookie = request.headers.get("cookie")?.split(";").map(part => part.trim()).find(part => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  const token = cookie && /^[a-f0-9]{64}$/i.test(cookie) ? cookie : null;
  if (!token) { clearCookie(); return respond({ error: "Please sign in again." }, 401); }
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return respond({ error: "Send a JSON request." }, 400);
  if (Number(request.headers.get("content-length")) > 8192) return respond({ error: "Request is too large." }, 413);
  let body: string;
  try {
    const raw = await request.text();
    if (raw.length > 8192) return respond({ error: "Request is too large." }, 413);
    const input = JSON.parse(raw);
    if (!input || typeof input !== "object" || Array.isArray(input)) return respond({ error: "Invalid request." }, 400);
    const result = validateProfilePatch(input);
    if (Object.keys(result.errors).length) return respond({ error: "Check the highlighted fields.", fields: result.errors }, 400);
    body = JSON.stringify(result.data);
  } catch { return respond({ error: "Invalid JSON request." }, 400); }
  try {
    const upstream = await (options.fetch ?? fetch)(`${getUsersApiBaseUrl()}/profile`, {
      method: "PATCH", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(90_000),
      headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body,
    });
    if (upstream.status === 401) { clearCookie(); return respond({ error: "Your session has expired. Please sign in again." }, 401); }
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      const messages: Record<number, string> = {
        400: "Check your details.",
        403: payload?.code === "EMAIL_VERIFIED" ? "Verified email cannot be changed." : "Account unavailable. Please contact support.",
        409: "This email is already registered.",
        429: "Too many requests. Please wait before trying again.",
        503: "This service is temporarily unavailable. Please try again later.",
      };
      const retry = upstream.headers.get("retry-after");
      if (upstream.status === 429) headers.set("Retry-After", retry && /^\d{1,5}$/.test(retry) ? retry : "60");
      return respond({ error: messages[upstream.status] ?? "Unable to complete this request. Please try again." }, upstream.status);
    }
    const user = safeCustomer(payload?.user);
    if (!user) return respond({ error: "Invalid response from the account service." }, 502);
    return respond({ user }, upstream.status);
  } catch { return respond({ error: "Unable to reach the account service. Check your connection and try again." }, 503); }
}
