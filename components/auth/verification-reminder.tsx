"use client";

import { useEffect, useId, useRef, useState } from "react";
import { authRequest, AuthError } from "@/lib/auth/client";
import { useSession } from "./session-provider";

const emptyCode = () => Array<string>(6).fill("");
const clock = (s: number) => [Math.floor(s / 60), s % 60].map(n => String(n).padStart(2, "0")).join(":");
const primary = "min-h-11 rounded-md bg-olive px-5 text-white disabled:opacity-50";

type Props = { checkout?: boolean; required?: boolean; onVerified?: () => void };

export function VerificationReminder({ checkout, required, onVerified }: Props) {
  const { user, setCustomer } = useSession();
  const inline = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const lock = useRef(false);
  const [busy, setBusy] = useState<"send" | "verify" | null>(null);
  const [digits, setDigits] = useState(emptyCode);
  const [error, setError] = useState("");
  const [expires, setExpires] = useState(0);
  const [retry, setRetry] = useState(0);
  const [now, setNow] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const remaining = Math.max(0, Math.ceil((expires - now) / 1000));
  const cooldown = Math.max(0, Math.ceil((retry - now) / 1000));
  const ticking = remaining > 0 || cooldown > 0;
  const active = remaining > 0 && attempts < 5;

  useEffect(() => {
    if (required) inline.current?.focus();
  }, [required]);
  useEffect(() => {
    if (!ticking) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [ticking]);

  if (!user) return null;
  if (user.emailVerified && !required) return checkout && !confirmed ? null :
    <span role="status" className="inline-flex rounded-full bg-green-100 px-3 py-1 text-sm font-medium text-green-800">Verified</span>;

  function resetInputs() {
    setDigits(emptyCode());
    requestAnimationFrame(() => inputs.current[0]?.focus());
  }

  async function request(action: "send" | "verify") {
    const otp = digits.join("");
    if (lock.current || !user || !confirmed && (action === "send" ? cooldown > 0 : !active || otp.length !== 6)) return;
    lock.current = true;
    setBusy(action);
    setError("");
    try {
      const result = confirmed ? { emailVerified: true } : action === "send"
        ? await authRequest("send-verification-otp", {})
        : await authRequest("verify-email-otp", { otp });
      if (result.emailVerified) {
        setConfirmed(true);
        const session = await authRequest("me");
        if (!dialog.current && !inline.current) return;
        if (!session.user?.emailVerified || session.user.id !== user.id) {
          setError("Unable to confirm verification. Please refresh your account.");
          return;
        }
        dialog.current?.close();
        setCustomer(session.user);
        onVerified?.();
        return;
      }
      const time = Date.now();
      setNow(time);
      setExpires(time + (result.expiresIn ?? 300) * 1000);
      setRetry(time + (result.resendAfter ?? 60) * 1000);
      setAttempts(0);
      resetInputs();
    } catch (cause) {
      if (cause instanceof AuthError) {
        if (cause.status === 401) {
          window.dispatchEvent(new Event("label-anaya:session-expired"));
          return;
        }
        if (cause.status === 429) {
          const time = Date.now();
          setNow(time);
          setRetry(time + cause.retryAfter * 1000);
          // An OTP may already have been sent from another page.
          if (cause.code === "OTP_RESEND_COOLDOWN" && !expires) {
            setExpires(time + (240 + cause.retryAfter) * 1000);
            resetInputs();
          }
        }
        if (cause.code === "INVALID_OTP") {
          setAttempts(n => n + 1);
          resetInputs();
        }
      }
      setError(cause instanceof Error ? cause.message : "Please try again later.");
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }

  function enter(index: number, text: string) {
    const numbers = text.replace(/\D/g, "").slice(0, 6);
    if (text && !numbers) return;
    const start = numbers.length === 6 ? 0 : index;
    const next = [...digits];
    if (numbers) next.splice(start, numbers.length, ...numbers);
    else next[start] = "";
    setDigits(next.slice(0, 6));
    inputs.current[Math.min(start + numbers.length, 5)]?.focus();
  }

  const controls = <>
      {confirmed ? <button className={primary} disabled={!!busy} onClick={() => void request("send")}>Refresh verification status</button> : <>
      {(!checkout || !!expires) && <p className="my-3 wrap-anywhere">{expires ? "Enter the OTP sent to" : "Send a six-digit OTP to"} <strong>{user.email}</strong></p>}
      {!!expires && <form onSubmit={event => { event.preventDefault(); void request("verify"); }}>
        <p className="mb-2 font-medium">Enter OTP</p>
        <div className="grid grid-cols-6 gap-1.5">
          {digits.map((digit, i) => <input key={i} ref={el => { inputs.current[i] = el; }}
            className="h-12 min-w-0 rounded-md border border-olive/40 bg-white text-center text-lg focus:outline-olive"
            aria-label={`OTP digit ${i + 1}`} inputMode="numeric" autoComplete={i ? "off" : "one-time-code"}
            disabled={!active || !!busy} value={digit} maxLength={i ? 1 : 6}
            onFocus={event => event.currentTarget.select()}
            onChange={event => enter(i, event.target.value)}
            onPaste={event => { event.preventDefault(); enter(i, event.clipboardData.getData("text")); }}
            onKeyDown={event => {
              if (event.key === "Backspace" && !digit && i) {
                event.preventDefault();
                enter(i - 1, "");
              }
            }} />)}
        </div>
        <p className="my-3 text-sm tabular-nums">{attempts >= 5 ? "Attempt limit reached. Request a new OTP." : remaining ? "OTP expires in " + clock(remaining) : "OTP expired. Request a new OTP."}</p>
        <button className={primary + " w-full"} disabled={!!busy || !active || digits.includes("")}>{busy === "verify" ? "Verifying..." : "Verify OTP"}</button>
      </form>}
      {(!checkout || !!expires) && <button type="button" className={expires ? "mt-3 min-h-11 w-full underline disabled:no-underline" : primary + " w-full"}
        disabled={!!busy || cooldown > 0} onClick={() => void request("send")}>
        {busy === "send" ? "Sending..." : cooldown ? "Resend OTP in " + clock(cooldown) : expires ? "Resend OTP" : "Send OTP"}
      </button>}
      </>}
      {error && <p role="alert" className="mt-2 text-sm text-red-800">{error}</p>}
  </>;

  if (checkout) return <section ref={inline} tabIndex={-1} aria-labelledby={title} className="mt-6 rounded-xl bg-peach p-5">
    <h2 id={title} className="mb-2 text-xl text-olive">Verify your email</h2>
    <p>Please verify your email before placing your order.</p>
    <div className="mt-3 flex flex-wrap items-center gap-4">
      <strong className="min-w-0 wrap-anywhere">{user.email}</strong>
      {!expires && !confirmed && <button type="button" className={primary} disabled={!!busy || cooldown > 0}
        onClick={() => void request("send")}>
        {busy ? "Sending..." : cooldown ? "Try again in " + clock(cooldown) : "Verify Email"}
      </button>}
    </div>
    <div className="max-w-sm">{controls}</div>
  </section>;

  return <div>
    <button type="button" className={primary} onClick={() => {
      setNow(Date.now());
      dialog.current?.showModal();
      inputs.current[0]?.focus();
    }}>Verify Email</button>
    <dialog ref={dialog} aria-labelledby={title} className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl bg-cream p-5 text-olive shadow-xl backdrop:bg-black/40 sm:p-7">
      <div className="flex items-center justify-between">
        <h2 id={title} className="text-xl">Verify your email</h2>
        <button type="button" className="size-11 text-2xl" aria-label="Close" onClick={() => dialog.current?.close()}>&times;</button>
      </div>
      {controls}
    </dialog>
  </div>;
}
