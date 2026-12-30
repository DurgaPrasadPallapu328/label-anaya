"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { authRequest, AuthError } from "@/lib/auth/client";
import { passwordError, safeReturnTo, validateAuth } from "@/lib/auth/validation";
import type { AuthAction, FieldErrors } from "@/lib/auth/types";
import { FormField, type Field } from "./form-field";
import { useSession } from "./session-provider";
import { cartActions } from "@/lib/cart/store";
import { useCooldown } from "./use-cooldown";

type FormAction = Extract<AuthAction, "login" | "register" | "change-password" | "verify-email">;
const email: Field = { name: "email", label: "Email address", type: "email", autoComplete: "email" };
const password: Field = { name: "password", label: "Password", type: "password", autoComplete: "current-password", help: passwordError };
const newPassword: Field = { ...password, name: "newPassword", label: "New password", autoComplete: "new-password" };
const confirmation: Field = { ...newPassword, name: "confirmPassword", label: "Confirm password", help: undefined };
const fields: Record<FormAction, Field[]> = {
  login: [email, { ...password, help: undefined }],
  register: [
    { name: "firstName", label: "First name", autoComplete: "given-name", maxLength: 80 },
    { name: "lastName", label: "Last name", autoComplete: "family-name", maxLength: 80, required: false },
    email, { name: "phone", label: "Phone number", type: "tel", autoComplete: "tel", required: false },
    { ...password, autoComplete: "new-password" }, confirmation,
  ],
  "change-password": [{ ...password, name: "currentPassword", label: "Current password", help: undefined }, newPassword, confirmation],
  "verify-email": [],
};
const labels: Record<FormAction, string> = { login: "Sign in", register: "Create account", "change-password": "Change password", "verify-email": "Verify Email" };
const LOGIN_PREFILL_KEY = "label-anaya:login-prefill";
let cachedLoginPrefill: { email: string; password: string } | null | undefined;

function readLoginPrefill() {
  if (cachedLoginPrefill !== undefined) return cachedLoginPrefill;
  cachedLoginPrefill = null;
  try {
    const raw = sessionStorage.getItem(LOGIN_PREFILL_KEY);
    sessionStorage.removeItem(LOGIN_PREFILL_KEY);
    const parsed = raw ? JSON.parse(raw) as { email?: unknown; password?: unknown } : null;
    if (typeof parsed?.email === "string" && typeof parsed.password === "string") cachedLoginPrefill = { email: parsed.email, password: parsed.password };
  } catch { /* Ignore unreadable prefill and leave the sign-in fields empty. */ }
  return cachedLoginPrefill;
}

function storeLoginPrefill(email: string, password: string) {
  cachedLoginPrefill = undefined;
  try { sessionStorage.setItem(LOGIN_PREFILL_KEY, JSON.stringify({ email, password })); }
  catch { /* Sign-in still works if the browser blocks session storage. */ }
}

export function clearLoginPrefill() {
  cachedLoginPrefill = null;
  try { sessionStorage.removeItem(LOGIN_PREFILL_KEY); } catch { /* Storage may be blocked. */ }
}

export function AuthForm({ action, token }: { action: FormAction; token?: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const session = useSession();
  const lock = useRef(false);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [invalidLink, setInvalidLink] = useState(false);
  const cooldown = useCooldown();
  const errorField = action === "login" ? "password" : action === "change-password" ? "newPassword" : null;
  const returnTo = search.get("returnTo") ? `?returnTo=${encodeURIComponent(safeReturnTo(search.get("returnTo")))}` : "";
  const prefill = useSyncExternalStore(
    () => () => {},
    () => action === "login" ? readLoginPrefill() : null,
    () => null,
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || cooldown.remaining || success) return;
    const form = event.currentTarget;
    const input = Object.fromEntries(new FormData(form).entries());
    if (action === "register") input.phone = phone;
    if (token) input.token = token;
    const validated = validateAuth(action, input);
    setErrors(validated.errors); setError("");
    if (Object.keys(validated.errors).length) {
      const firstInvalid = fields[action].find(field => validated.errors[field.name]);
      if (firstInvalid) form.querySelector<HTMLInputElement>(`[name="${firstInvalid.name}"]`)?.focus();
      if (!firstInvalid) setError("Please check the highlighted fields.");
      return;
    }
    lock.current = true; setBusy(true);
    try {
      const result = await authRequest(action, validated.data);
      form.reset();
      setPhone("");
      if (action === "login" && result.user) {
        session.setCustomer(result.user);
        try { await cartActions.setAccount(result.user.id); }
        catch { setError("Signed in, but your bag could not be merged. Your saved items are safe; open the bag to try again."); }
        cachedLoginPrefill = null;
        router.replace(safeReturnTo(search.get("returnTo")));
      } else if (action === "register") {
        storeLoginPrefill(validated.data.email || "", validated.data.password || "");
        const params = new URLSearchParams({ registered: "1" });
        const returnTo = search.get("returnTo");
        if (returnTo) params.set("returnTo", safeReturnTo(returnTo));
        router.replace(`/login?${params.toString()}`);
      } else if (action === "verify-email") {
        setSuccess("Your email has been verified.");
        await session.refresh();
      } else {
        session.setCustomer(null, action === "change-password" ? "/login" : undefined);
        setSuccess("Your password has been updated. Please sign in again.");
        if (action === "change-password") router.replace("/login?passwordChanged=1");
      }
    } catch (cause) {
      const failure = cause instanceof AuthError ? cause : new AuthError("Unable to complete your request. Please try again.", 0);
      const fieldErrors = action === "register" && failure.status === 409
        ? { email: failure.message }
        : action === "change-password" && failure.status === 403
        ? { currentPassword: "The current password is incorrect." }
        : failure.fields;
      setErrors(fieldErrors);
      const firstInvalid = fields[action].find(field => fieldErrors[field.name]);
      if (!firstInvalid) setError(failure.message);
      else requestAnimationFrame(() => form.querySelector<HTMLInputElement>(`[name="${firstInvalid.name}"]`)?.focus());
      if (failure.status === 429) cooldown.start(failure.retryAfter);
      if (action === "verify-email" && failure.status === 400 && failure.message !== "Choose a different password.") setInvalidLink(true);
    } finally { lock.current = false; setBusy(false); }
  }

  return <>
    {action === "login" && search.get("passwordChanged") === "1" && <p className="auth-notice" role="status">Your password has been updated. Please sign in again.</p>}
    {action === "login" && search.get("registered") === "1" && <p className="auth-notice" role="status">Your account has been created. Sign in to verify your email.</p>}
    {success ? <div className="auth-notice" role="status">{success}</div> : !invalidLink && <form key={prefill ? "registered-prefill" : action} noValidate onSubmit={submit} className="auth-form" aria-label={labels[action]} aria-busy={busy}>
      <fieldset disabled={busy} className="auth-fields">{fields[action].map(field => <FormField key={field.name} value={field.type === "tel" ? phone : undefined} onValueChange={field.type === "tel" ? setPhone : undefined} field={{ ...field, defaultValue: prefill && (field.name === "email" || field.name === "password") ? prefill[field.name] : field.defaultValue }} error={errors[field.name]}>
        {field.name === errorField && error && <p role="alert" className="auth-error">{error}</p>}
        {action === "login" && field.name === "password" && <div className="auth-recovery"><Link href={`/register${returnTo}`}>Create an account</Link><Link href="/forgot-password">Forgot password?</Link></div>}
      </FormField>)}</fieldset>
      {action === "register" && <nav className="auth-links" aria-label="Account options"><Link href={`/login${returnTo}`}>Sign in</Link></nav>}
      <button className="auth-button" type="submit" disabled={busy || cooldown.remaining > 0}>{busy ? "Please wait…" : cooldown.remaining ? `Try again in ${cooldown.remaining}s` : labels[action]}</button>
    </form>}
    {!errorField && <p role="alert" className="auth-error">{error}</p>}
    {invalidLink && <p className="auth-help">This link may have expired or already been used. Sign in and request a fresh verification email from My Account.</p>}
    {action !== "login" && action !== "register" && action !== "change-password" && <nav className="auth-links" aria-label="Account options">
      <Link href={`/login${returnTo}`}>Sign in</Link>
      {action === "verify-email" && <Link href="/account">My Account / resend verification</Link>}
    </nav>}
  </>;
}
