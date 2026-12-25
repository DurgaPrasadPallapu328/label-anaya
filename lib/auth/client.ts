import type { Address, AddressCreate, AddressPatch, AuthAction, AuthFields, Customer, FieldErrors, ProfilePatch } from "./types";

export class AuthError extends Error {
  constructor(message: string, public status: number, public fields: FieldErrors = {}, public retryAfter = 60, public code?: string) { super(message); }
}

type AuthResult = { expiresIn?: number; resendAfter?: number; verified?: boolean; resetToken?: string; user?: Customer; verification?: string; emailVerified?: boolean; message?: string };
let queue: Promise<unknown> = Promise.resolve();

export async function withCustomerAuthLock<T>(perform: () => Promise<T>): Promise<T> {
  // Cookies are shared by tabs. Serialize reads and mutations until Set-Cookie has
  // been applied, so an old /me 401 cannot clear a more recent login cookie.
  if (typeof navigator !== "undefined" && navigator.locks) return await navigator.locks.request("label-anaya:customer-auth", perform);
  const result = queue.then(perform, perform);
  // Only retain completion, never a resolved password recovery token.
  queue = result.then(() => {}, () => {});
  return result;
}

export async function authRequest(action: AuthAction, data?: AuthFields): Promise<AuthResult> {
  return withCustomerAuthLock(() => performRequest(action, data));
}

export async function profileRequest(data: ProfilePatch): Promise<{ user: Customer }> {
  return withCustomerAuthLock(() => performProfileRequest(data));
}

export async function listAddresses(): Promise<{ addresses: Address[] }> {
  return withCustomerAuthLock(() => performAddressRequest<{ addresses: Address[] }>("/api/users/addresses", "GET"));
}

export async function getAddress(id: string): Promise<{ address: Address }> {
  return withCustomerAuthLock(() => performAddressRequest<{ address: Address }>(`/api/users/addresses/${id}`, "GET"));
}

export async function createAddress(data: AddressCreate): Promise<{ address: Address }> {
  return withCustomerAuthLock(() => performAddressRequest<{ address: Address }>("/api/users/addresses", "POST", data));
}

export async function updateAddress(id: string, data: AddressPatch): Promise<{ address: Address }> {
  return withCustomerAuthLock(() => performAddressRequest<{ address: Address }>(`/api/users/addresses/${id}`, "PATCH", data));
}

export async function setDefaultAddress(id: string): Promise<{ address: Address }> {
  return withCustomerAuthLock(() => performAddressRequest<{ address: Address }>(`/api/users/addresses/${id}/default`, "PATCH"));
}

export async function deleteAddress(id: string): Promise<void> {
  return withCustomerAuthLock(() => performAddressRequest<void>(`/api/users/addresses/${id}`, "DELETE"));
}

async function performRequest(action: AuthAction, data?: AuthFields): Promise<AuthResult> {
  let response: Response;
  try {
    response = await fetch(`/api/auth/${action}`, {
      method: action === "me" ? "GET" : action === "change-password" ? "PATCH" : "POST",
      credentials: "same-origin", cache: "no-store", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(95_000),
      ...(data ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) } : {}),
    });
  } catch { throw new AuthError("Unable to reach the account service. Check your connection and try again.", 0); }
  if (response.status === 204) return {};
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && !["login", "me", "forgot-password", "verify-reset-otp", "reset-password"].includes(action)) window.dispatchEvent(new Event("label-anaya:session-expired"));
    throw new AuthError(payload.error || "Unable to complete this request. Please try again.", response.status, payload.fields, Number(response.headers.get("retry-after")) || 60, payload.code);
  }
  return payload;
}

async function performProfileRequest(data: ProfilePatch): Promise<{ user: Customer }> {
  let response: Response;
  try {
    response = await fetch("/api/users/profile", {
      method: "PATCH", credentials: "same-origin", cache: "no-store", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(95_000),
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    });
  } catch { throw new AuthError("Unable to reach the account service. Check your connection and try again.", 0); }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new Event("label-anaya:session-expired"));
    throw new AuthError(payload.error || "Unable to complete this request. Please try again.", response.status, payload.fields, Number(response.headers.get("retry-after")) || 60);
  }
  return { user: payload.user };
}

async function performAddressRequest<T>(path: string, method: string, data?: AddressCreate | AddressPatch): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method, credentials: "same-origin", cache: "no-store", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(95_000),
      ...(data ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) } : {}),
    });
  } catch { throw new AuthError("Unable to reach the account service. Check your connection and try again.", 0); }
  if (response.status === 204) return undefined as T;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new Event("label-anaya:session-expired"));
    throw new AuthError(payload.error || "Unable to complete this request. Please try again.", response.status, payload.fields, Number(response.headers.get("retry-after")) || 60);
  }
  return payload as T;
}
