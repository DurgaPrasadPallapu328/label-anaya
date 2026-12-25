"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { authRequest, AuthError } from "@/lib/auth/client";
import { safeReturnTo, validateAuth } from "@/lib/auth/validation";
import type { AuthAction, FieldErrors } from "@/lib/auth/types";
import { FormField, type Field } from "./form-field";
import { useSession } from "./session-provider";
import { cartActions } from "@/lib/cart/store";
import { useCooldown } from "./use-cooldown";

type FormAction = Extract<AuthAction, "login" | "register" | "forgot-password" | "reset-password" | "change-password" | "verify-email">;
const email: Field = { name: "email", label: "Email address", type: "email", autoComplete: "email" };
const password: Field = { name: "password", label: "Password", type: "password", autoComplete: "current-password", help: "Use 12–128 characters. Spaces in your password are preserved." };
const newPassword: Field = { ...password, name: "newPassword", label: "New password", autoComplete: "new-password" };
const confirmation: Field = { ...newPassword, name: "confirmPassword", label: "Confirm password", help: undefined };
const fields: Record<FormAction, Field[]> = {
  login: [email, { ...password, help: undefined }],
  register: [
    { name: "firstName", label: "First name", autoComplete: "given-name", maxLength: 80 },
    { name: "lastName", label: "Last name", autoComplete: "family-name", maxLength: 80, required: false },
    email, { name: "phone", label: "Phone number", type: "tel", autoComplete: "tel", required: false, maxLength: 16, help: "International format, for example +14155552671." },
    { ...password, autoComplete: "new-password" }, confirmation,
  ],
  "forgot-password": [email],
  "reset-password": [newPassword, confirmation],
  "change-password": [{ ...password, name: "currentPassword", label: "Current password" }, newPassword, confirmation],
  "verify-email": [],
};
const labels: Record<FormAction, string> = { login: "Sign in", register: "Create account", "forgot-password": "Send reset link", "reset-password": "Reset password", "change-password": "Change password", "verify-email": "Verify Email" };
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

export function AuthForm({ action, token }: { action: FormAction; token?: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const session = useSession();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [invalidLink, setInvalidLink] = useState(false);
  const cooldown = useCooldown();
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
    if (token) input.token = token;
    const validated = validateAuth(action, input);
    setErrors(validated.errors); setError("");
    if (Object.keys(validated.errors).length) {
      const firstInvalid = fields[action].find(field => validated.errors[field.name]);
      if (firstInvalid) form.querySelector<HTMLInputElement>(`[name="${firstInvalid.name}"]`)?.focus();
      setError("Please check the highlighted fields.");
      return;
    }
    lock.current = true; setBusy(true);
    try {
      const result = await authRequest(action, validated.data);
      form.reset();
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
        if (result.verification === "unavailable") params.set("verification", "unavailable");
        router.replace(`/login?${params.toString()}`);
      } else if (action === "forgot-password") {
        setSuccess("If the account is eligible, a reset link will be sent. Please check your inbox. Links expire after 15 minutes.");
      } else if (action === "verify-email") {
        setSuccess("Your email has been verified.");
        await session.refresh();
      } else {
        session.setCustomer(null, action === "change-password" ? "/login" : undefined);
        setSuccess("Your password has been updated. Please sign in again.");
        if (action === "change-password") router.replace("/login?passwordChanged=1");
        if (action === "reset-password") router.refresh();
      }
    } catch (cause) {
      const failure = cause instanceof AuthError ? cause : new AuthError("Unable to complete your request. Please try again.", 0);
      setError(failure.message); setErrors(failure.fields);
      if (action === "change-password" && failure.status === 403) setErrors({ currentPassword: "The current password is incorrect." });
      if (failure.status === 429) cooldown.start(failure.retryAfter);
      if (["verify-email", "reset-password"].includes(action) && failure.status === 400 && failure.message !== "Choose a different password.") setInvalidLink(true);
    } finally { lock.current = false; setBusy(false); }
  }

  return <>
    {action === "login" && search.get("passwordChanged") === "1" && <p className="auth-notice" role="status">Your password has been updated. Please sign in again.</p>}
    {action === "login" && search.get("registered") === "1" && <p className="auth-notice" role="status">{search.get("verification") === "unavailable" ? "Your account has been created, but we could not send the verification email. Sign in to request another email from My Account." : "Your account has been created. Check your inbox for a verification link, then sign in. You can also sign in before verifying your email."}</p>}
    {success ? <div className="auth-notice" role="status">{success}</div> : !invalidLink && <form key={prefill ? "registered-prefill" : action} noValidate onSubmit={submit} className="auth-form" aria-label={labels[action]} aria-busy={busy}>
      <fieldset disabled={busy} className="auth-fields">{fields[action].map(field => <FormField key={field.name} field={{ ...field, defaultValue: prefill && (field.name === "email" || field.name === "password") ? prefill[field.name] : field.defaultValue }} error={errors[field.name]}>
        {action === "login" && field.name === "password" && <div className="auth-recovery"><Link href="/forgot-password">Forgot password?</Link></div>}
      </FormField>)}</fieldset>
      <button className="auth-button" type="submit" disabled={busy || cooldown.remaining > 0}>{busy ? "Please wait…" : cooldown.remaining ? `Try again in ${cooldown.remaining}s` : labels[action]}</button>
    </form>}
    <p role="alert" className="auth-error">{error}</p>
    {invalidLink && <p className="auth-help">This link may have expired or already been used. {action === "reset-password" ? "Request a fresh password reset link." : "Sign in and request a fresh verification email from My Account."}</p>}
    <nav className="auth-links" aria-label="Account options">
      {action === "login" ? <Link href={`/register${search.get("returnTo") ? `?returnTo=${encodeURIComponent(safeReturnTo(search.get("returnTo")))}` : ""}`}>Create an account</Link> : <Link href={`/login${search.get("returnTo") ? `?returnTo=${encodeURIComponent(safeReturnTo(search.get("returnTo")))}` : ""}`}>Sign in</Link>}
      {action === "register" && <Link href="/forgot-password">Recover your password</Link>}
      {(action === "reset-password" && invalidLink) && <Link href="/forgot-password">Request a new reset link</Link>}
      {action === "verify-email" && <Link href="/account">My Account / resend verification</Link>}
      {action === "change-password" && <Link href="/account">My Account</Link>}
    </nav>
  </>;
}
