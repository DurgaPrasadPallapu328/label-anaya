"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { authRequest, AuthError } from "@/lib/auth/client";
import type { FieldErrors } from "@/lib/auth/types";
import { validateAuth, validResetToken } from "@/lib/auth/validation";
import { clearLoginPrefill } from "./auth-form";
import { AuthShell } from "./auth-shell";
import { FormField } from "./form-field";
import { useSession } from "./session-provider";
import "./password-recovery.css";

type Step = "email" | "otp" | "password" | "expired" | "done";
const titles = {
  email: "Forgot Password?", otp: "Verify Your Email", password: "Create New Password",
  expired: "Request a New OTP", done: "Password Reset Successful",
};
const descriptions = {
  email: "Enter your registered email address and we'll send you a verification code to reset your password.",
  otp: "If an eligible account exists, check your inbox for a 6-digit code.",
  password: "Please enter a new password for your Label Anaya account.",
  expired: "Your password reset session has expired. Please request a new OTP.",
  done: "Your password has been updated successfully. Please sign in with your new password.",
};
const buttons = { email: "Send OTP", otp: "Verify OTP", password: "Reset Password" };

function clock(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
}

function masked(email: string) {
  const [name, domain] = email.split("@");
  return name.slice(0, name.length > 2 ? 2 : 1) + "***@" + domain;
}

export function PasswordRecovery() {
  const { setCustomer } = useSession();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [cursor, setCursor] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<FieldErrors>({});
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(0);
  const [expiry, setExpiry] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [retryAt, setRetryAt] = useState(0);
  const token = useRef("");
  const pending = useRef(false);
  const generation = useRef(0);
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const remaining = (end: number) => Math.max(0, Math.ceil((end - now) / 1000));
  const expires = remaining(expiry);
  const retry = remaining(retryAt);
  const resend = Math.max(retry, remaining(resendAt));

  const clear = useCallback((next: Step, forgetEmail = false) => {
    generation.current++;
    token.current = "";
    pending.current = false;
    form.current?.reset();
    setBusy(false);
    setFields({});
    setError("");
    setNotice("");
    setOtp("");
    setCursor(0);
    if (forgetEmail) setEmail("");
    setExpiry(0);
    setResendAt(0);
    setRetryAt(0);
    setStep(next);
  }, []);

  useEffect(() => {
    // Next can retain a hidden route during back/forward navigation.
    const leave = () => clear("email", true);
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [clear]);

  const ticking = !!(expires || resend) || step === "password";
  useEffect(() => {
    if (!ticking) return;
    function tick() {
      const time = Date.now();
      setNow(time);
      if (step === "password" && time >= expiry && !pending.current) clear("expired");
    }
    const timer = window.setInterval(tick, 500);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [ticking, step, expiry, clear]);

  useEffect(() => {
    if (step === "otp" && !busy) input.current?.focus();
    if (step === "password" && !busy) form.current?.querySelector("input")?.focus();
  }, [step, busy]);

  async function submit(event: FormEvent<HTMLFormElement>, again = false) {
    event.preventDefault();
    const time = Date.now();
    if (pending.current || time < retryAt || (again && time < resendAt)) return;
    if (step === "password" && (!token.current || time >= expiry)) return clear("expired");
    if (step === "otp" && !again && time >= expiry) return setNow(time);
    const action = step === "email" || again ? "forgot-password" : step === "otp" ? "verify-reset-otp" : "reset-password";
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const { data, errors } = validateAuth(action, { ...values, email, otp, token: token.current });
    setError(""); setNotice(""); setFields(errors);
    if (Object.keys(errors).length) {
      form.current?.querySelector<HTMLInputElement>('[name="' + Object.keys(errors)[0] + '"]')?.focus();
      return;
    }
    const version = generation.current;
    pending.current = true;
    setBusy(true);
    try {
      const result = await authRequest(action, data);
      if (version !== generation.current) return;
      const start = Date.now();
      setNow(start);
      const invalid = new AuthError("Unable to confirm your request. Please try again.", 502);
      if (action === "reset-password") {
        if (!result?.message) throw invalid;
        clear("done", true);
        clearLoginPrefill();
        setCustomer(null);
        return;
      }
      if (!result?.expiresIn || result.expiresIn <= 0) throw invalid;
      if (action === "forgot-password") {
        if (result.resendAfter === undefined) throw invalid;
        setEmail(data.email);
        setResendAt(start + result.resendAfter * 1000);
        if (again) setNotice("If eligible, you will receive a new code. Use the most recent OTP.");
        setStep("otp");
      } else {
        if (result.verified !== true || !validResetToken(result.resetToken)) throw invalid;
        token.current = result.resetToken;
        setResendAt(0);
        setStep("password");
      }
      setExpiry(start + result.expiresIn * 1000);
      setOtp(""); setCursor(0);
    } catch (cause) {
      if (version !== generation.current) return;
      const failure = cause instanceof AuthError ? cause : new AuthError("Unable to complete your request. Please try again.", 0);
      if (failure.code === "INVALID_RESET_TOKEN" || (step === "password" && Date.now() >= expiry)) return clear("expired");
      if (failure.status === 429) {
        const start = Date.now();
        setNow(start);
        setRetryAt(start + failure.retryAfter * 1000);
      } else if (failure.code === "INVALID_EMAIL") setFields({ email: failure.message });
      else if (failure.code === "INVALID_OTP") setFields({ otp: failure.message });
      else if (["PASSWORD_REUSE_NOT_ALLOWED", "INVALID_PASSWORD"].includes(failure.code ?? "")) setFields({ newPassword: failure.message });
      else setError(failure.message);
    } finally {
      if (version === generation.current) { pending.current = false; setBusy(false); }
    }
  }

  return <AuthShell variant="split" title={titles[step]} description={descriptions[step]}>
    {step === "done" ? <div className="recovery-success" role="status">
      <svg viewBox="0 0 24 24" width="52" height="52" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m7 12 3 3 7-7" strokeWidth="2"/></svg>
      <Link className="auth-button" replace href="/login">Back to Login</Link>
    </div> : <>
      {step === "expired" ? <button type="button" className="auth-button mt-5" onClick={() => clear("email")}>Request New OTP</button> :
      <form ref={form} key={step} className="auth-form" aria-label={titles[step]} aria-busy={busy} noValidate
        onSubmit={event => void submit(event, (event.nativeEvent as SubmitEvent).submitter?.id === "resend-otp")}>
        <fieldset className="auth-fields" disabled={busy}>
          {step === "email" && <FormField field={{ name: "email", label: "Email Address", type: "email", autoComplete: "email" }}
            error={fields.email} value={email} onChange={e => { setEmail(e.target.value); setFields({}); setError(""); }} />}
          {step === "otp" && <>
            <div className="recovery-address"><strong>{masked(email)}</strong><button className="auth-text-link" type="button" onClick={() => clear("email")}>Change Email</button></div>
            <div>
              <div className="recovery-code-label">
                <label htmlFor="recovery-code">Enter OTP</label>
                {expires > 0 && <span>OTP expires in <b>{clock(expires)}</b></span>}
              </div>
              <div className="recovery-digits">
                <input id="recovery-code" name="otp" ref={input} type="text" maxLength={6} inputMode="numeric" autoComplete="one-time-code"
                  required value={otp} aria-invalid={!!fields.otp} aria-describedby="otp-feedback"
                  onClick={event => {
                    const el = event.currentTarget;
                    const bounds = el.getBoundingClientRect();
                    const pos = Math.min(otp.length, Math.floor(6 * (event.clientX - bounds.left) / bounds.width));
                    el.setSelectionRange(pos, pos);
                    setCursor(pos);
                  }}
                  onSelect={e => setCursor(e.currentTarget.selectionStart ?? 0)}
                  onPaste={e => {
                    const digits = e.clipboardData.getData("text").replace(/\D/g, "");
                    if (digits.length !== 6) return;
                    e.preventDefault();
                    setOtp(digits); setCursor(6);
                    setFields({}); setError("");
                  }}
                  onChange={e => {
                    const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
                    setOtp(digits); setCursor(e.target.selectionStart ?? digits.length); setFields({}); setError("");
                  }} />
                {Array.from({length: 6}, (_, i) => <span key={i} aria-hidden="true" data-active={i === Math.min(cursor, 5)}>{otp[i]}</span>)}
              </div>
              <p id="otp-feedback" className="auth-error" role="alert">{expires ? fields.otp : "Your OTP has expired. Please request a new OTP."}</p>
            </div>
          </>}
          {step === "password" && <>
            <FormField field={{ name: "newPassword", type: "password", label: "New Password", autoComplete: "new-password", help: "Use 12 to 128 characters, including at least one non-space character." }} error={fields.newPassword} />
            <FormField field={{ name: "confirmPassword", type: "password", label: "Confirm New Password", autoComplete: "new-password" }} error={fields.confirmPassword} />
          </>}
        </fieldset>
        {notice && <p role="status">{notice}</p>}
        {(error || retry > 0) && <p role="alert" className="auth-error">{retry ? "Too many requests. Try again in " + clock(retry) : error}</p>}
        {step === "email" && <nav className="auth-links" aria-label="Account options"><Link href="/login">Back to Login</Link></nav>}
        <button className="auth-button" type="submit" disabled={busy || !!retry || (step === "otp" && !expires)}>{busy ? "Please wait..." : buttons[step]}</button>
        {step === "otp" && <button type="submit" id="resend-otp" className="auth-text-link" disabled={busy || !!resend}>
          {resend ? "Resend OTP in " + clock(resend) : "Resend OTP"}
        </button>}
      </form>}
      {step !== "email" && <nav className="auth-links"><Link href="/login">Back to Login</Link></nav>}
    </>}
  </AuthShell>;
}