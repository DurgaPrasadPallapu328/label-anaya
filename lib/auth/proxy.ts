import { getAuthApiBaseUrl } from "../../backend-api/endpoints";
import { passwordError, validateAuth, validResetToken } from "./validation";
import type { Customer } from "./types";

const routes: Record<string, { method: string; protected?: boolean; body?: boolean }> = {
  login: { method: "POST", body: true },
  register: { method: "POST", body: true },
  me: { method: "GET", protected: true },
  logout: { method: "POST", protected: true },
  "change-password": { method: "PATCH", protected: true, body: true },
  "verify-reset-otp": { method: "POST", body: true },
  "forgot-password": { method: "POST", body: true },
  "reset-password": { method: "POST", body: true },
  "send-verification-otp": { method: "POST", protected: true, body: true },
  "verify-email-otp": { method: "POST", protected: true, body: true },
  "verify-email": { method: "POST", body: true },
  "send-verification-email": { method: "POST", protected: true },
};

export function sessionCookieName(production = process.env.NODE_ENV === "production") {
  return production ? "__Host-label-anaya-session" : "label-anaya-session";
}

export function sameOrigin(request: Request) {
  try {
    const url = new URL(request.url);
    const host = request.headers.get("host");
    // Next normalizes loopback names and can construct request.url from its
    // listener hostname. Host is the browser's authority; forwarded hosts are
    // deliberately ignored. Keep the request's protocol for the comparison.
    const expected = host ? new URL(`${url.protocol}//${host}`) : url;
    if (expected.username || expected.password || (host && (expected.pathname !== "/" || expected.search || expected.hash))) return false;
    return request.headers.get("origin") === expected.origin && request.headers.get("sec-fetch-site") !== "cross-site";
  } catch { return false; }
}

export function safeCustomer(value: unknown): Customer | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const strings = ["id", "userCode", "firstName", "email", "role", "status"] as const;
  if (strings.some(key => typeof row[key] !== "string") || typeof row.emailVerified !== "boolean" || !["lastName", "phone"].every(key => row[key] === null || typeof row[key] === "string")) return null;
  return Object.fromEntries([...strings, "lastName", "phone", "emailVerified"].map(key => [key, row[key]])) as Customer;
}

export async function handleAuth(request: Request, action: string, options: { fetch?: typeof fetch; production?: boolean } = {}) {
  const production = options.production ?? process.env.NODE_ENV === "production";
  const cookieName = sessionCookieName(production);
  const headers = new Headers({ "Cache-Control": "private, no-store, max-age=0", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff", Vary: "Cookie" });
  const respond = (body: unknown, status: number) => status === 204 ? new Response(null, { status, headers }) : Response.json(body, { status, headers });
  const clearCookie = () => headers.set("Set-Cookie", `${cookieName}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${production ? "; Secure" : ""}`);
  const route = Object.hasOwn(routes, action) ? routes[action] : undefined;
  if (!route) return respond({ error: "Unknown authentication route." }, 404);
  if (request.method !== route.method) { headers.set("Allow", route.method); return respond({ error: "Method not allowed." }, 405); }
  if (route.method !== "GET" && !sameOrigin(request)) return respond({ error: "Request origin is not allowed." }, 403);
  const cookie = request.headers.get("cookie")?.split(";").map(part => part.trim()).find(part => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  const token = cookie && /^[a-f0-9]{64}$/i.test(cookie) ? cookie : null;
  if (route.protected && !token) { clearCookie(); return respond({ error: "Please sign in again." }, 401); }
  let body: string | undefined;
  if (route.body) {
    if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return respond({ error: "Send a JSON request." }, 400);
    if (Number(request.headers.get("content-length")) > 8192) return respond({ error: "Request is too large." }, 413);
    try {
      const raw = await request.text();
      if (raw.length > 8192) return respond({ error: "Request is too large." }, 413);
      const input = JSON.parse(raw);
      if (!input || typeof input !== "object" || Array.isArray(input)) return respond({ error: "Invalid request." }, 400);
      const result = validateAuth(action, input);
      if (Object.keys(result.errors).length) return respond({ error: "Check the highlighted fields.", fields: result.errors }, 400);
      body = JSON.stringify(result.data);
    } catch { return respond({ error: "Invalid JSON request." }, 400); }
  }
  try {
    const upstream = await (options.fetch ?? fetch)(`${getAuthApiBaseUrl()}/${action}`, {
      method: route.method, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(90_000),
      headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}), ...(route.protected ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body } : {}),
    });
    if (route.protected && upstream.status === 401) clearCookie();
    if (upstream.status === 204 && action === "logout") { clearCookie(); return respond(null, 204); }
    const payload = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      const messages: Record<number, string> = {
        400: "Check your details or request a new link if this one has expired or was already used.",
        401: action === "login" ? "Invalid email or password." : "Your session has expired. Please sign in again.",
        403: action === "change-password" ? "Incorrect current password." : "Account unavailable. Please contact support.",
        409: "This email is already registered. Sign in or recover your password.",
        429: "Too many requests. Please wait before trying again.",
        503: "This service is temporarily unavailable. Please try again later.",
      };
      if (action === "register" && [400, 422].includes(upstream.status)) {
        const messagesByField = {
          firstName: "Enter a valid first name.",
          lastName: "Enter a valid last name or leave it blank.",
          email: "Enter a valid email address.",
          phone: "Enter a valid phone number for the selected country.",
          password: passwordError,
        };
        const fields = Object.fromEntries(Object.entries(messagesByField).filter(([name]) => {
          const code = "INVALID_" + name.replace(/[A-Z]/g, letter => "_" + letter).toUpperCase();
          return payload?.fields?.[name] || payload?.errors?.[name] || payload?.field === name ||
            payload?.code === code || (name === "phone" && payload?.code === "INVALID_PHONE_NUMBER");
        }));
        return respond({ error: "Check your registration details and try again.", fields }, upstream.status);
      }
      const retry = upstream.headers.get("retry-after");
      if (upstream.status === 429) {
        const seconds = retry && /^\d+$/.test(retry) ? Number(retry) : Math.ceil((Date.parse(retry ?? "") - Date.now()) / 1000);
        headers.set("Retry-After", String(Number.isSafeInteger(seconds) && seconds > 0 ? seconds : 60));
      }
      if (action === "send-verification-otp" || action === "verify-email-otp") {
        const errors = new Map([
          ["INVALID_OTP", "Invalid or expired OTP."],
          ["OTP_RESEND_COOLDOWN", "Please wait before requesting another OTP."],
          ["RATE_LIMIT_EXCEEDED", "Too many attempts. Please try again later."],
          ["EMAIL_SERVICE_UNAVAILABLE", "Email service unavailable. Please try again later."],
        ]);
        if (errors.has(payload?.code)) return respond({ code: payload.code, error: errors.get(payload.code) }, upstream.status);
        return respond({ error: upstream.status === 401 ? messages[401] : "Unable to verify your email. Please try again later." }, upstream.status);
      }
      if (["forgot-password", "verify-reset-otp", "reset-password"].includes(action)) {
        const errors = new Map([
          ["INVALID_EMAIL", "Enter a valid email address."],
          ["INVALID_OTP", "Invalid or expired OTP. Please try again or request a new OTP."],
          ["INVALID_PASSWORD", passwordError],
          ["PASSWORD_REUSE_NOT_ALLOWED", "Your new password must be different from your previous password."],
          ["INVALID_RESET_TOKEN", "Your password reset session has expired. Please request a new OTP."],
        ]);
        if (upstream.status === 400 && errors.has(payload?.code)) {
          return respond({ code: payload.code, error: errors.get(payload.code) }, 400);
        }
        const error = upstream.status === 503 ? "Password recovery is temporarily unavailable. Please try again later."
          : upstream.status === 429 ? messages[429] : "Unable to complete password recovery. Please try again.";
        return respond({ error }, upstream.status);
      }
      return respond({ error: messages[upstream.status] ?? "Unable to complete this request. Please try again." }, upstream.status);
    }
    const unexpected = () => respond({ error: "Unable to confirm the request. Please try again." }, 502);
    if (action === "forgot-password" || action === "verify-reset-otp") {
      if (upstream.status !== 200 || !Number.isSafeInteger(payload?.expiresIn) || payload.expiresIn <= 0) return unexpected();
      const { expiresIn, resendAfter, verified, resetToken } = payload;
      if (action === "verify-reset-otp") {
        if (verified !== true || !validResetToken(resetToken)) return unexpected();
        return respond({ verified, resetToken, expiresIn }, 200);
      }
      if (typeof payload.message !== "string" || !payload.message.trim() || !Number.isSafeInteger(resendAfter) || resendAfter < 0) return unexpected();
      return respond({ message: "If an eligible account exists, a password reset OTP will be sent.", expiresIn, resendAfter }, 200);
    }
    if (action === "reset-password" && (upstream.status !== 200 || typeof payload?.message !== "string" || !payload.message.trim())) return unexpected();
    if (["login", "register", "me"].includes(action)) {
      const user = safeCustomer(payload?.user);
      if (!user) return respond({ error: "Invalid response from the account service." }, 502);
      if (action === "login") {
        const expires = new Date(payload.expiresAt);
        if (typeof payload.token !== "string" || !/^[a-f0-9]{64}$/i.test(payload.token) || !Number.isFinite(expires.getTime()) || expires.getTime() <= Date.now() || expires.getTime() > Date.now() + 25 * 60 * 60 * 1000) return respond({ error: "Invalid session response." }, 502);
        headers.set("Set-Cookie", `${cookieName}=${payload.token}; Path=/; HttpOnly; SameSite=Lax; Expires=${expires.toUTCString()}${production ? "; Secure" : ""}`);
      }
      return respond(action === "register" ? { user, verification: ["sent", "cooldown", "unavailable"].includes(payload.verification) ? payload.verification : "unavailable" } : { user }, upstream.status);
    }
    if (["change-password", "reset-password"].includes(action)) { clearCookie(); return respond({ message: "Password updated. Please sign in again." }, upstream.status); }
    if (action === "send-verification-otp") {
      if (payload?.verification === "already_verified" && payload.emailVerified === true) return respond({ verification: "already_verified", emailVerified: true }, 200);
      const { verification, expiresIn, resendAfter } = payload ?? {};
      if (verification !== "otp_sent" || !Number.isSafeInteger(expiresIn) || expiresIn <= 0 || !Number.isSafeInteger(resendAfter) || resendAfter < 0) return unexpected();
      return respond({ verification, expiresIn, resendAfter }, 200);
    }
    if (action === "verify-email-otp") return payload?.emailVerified === true ? respond({ emailVerified: true }, 200) : unexpected();
    if (action === "send-verification-email") {
      if (!["sent", "already_verified"].includes(payload?.verification)) return respond({ error: "Invalid response from the email service." }, 502);
      return respond({ verification: payload.verification }, upstream.status);
    }
    if (action === "verify-email") return payload?.emailVerified === true ? respond({ emailVerified: true }, upstream.status) : respond({ error: "Unable to verify this link." }, 502);
    return respond({ error: "Unexpected response from the account service." }, 502);
  } catch { return respond({ error: "Unable to reach the account service. Check your connection and try again." }, 503); }
}
