"use client";

import { useRef, useState } from "react";
import { authRequest, AuthError } from "@/lib/auth/client";
import { useSession } from "./session-provider";
import { useCooldown } from "./use-cooldown";

export function VerificationReminder() {
  const { user, refresh } = useSession();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const cooldown = useCooldown();
  if (!user || user.emailVerified) return null;
  async function resend() {
    if (lock.current || cooldown.remaining) return;
    lock.current = true; setBusy(true); setMessage(""); setError("");
    try {
      const result = await authRequest("send-verification-email");
      if (result.verification === "already_verified") { setMessage("Your email is already verified."); await refresh(); }
      else { setMessage("Verification email sent. Check your inbox. The link expires in 24 hours."); cooldown.start(); }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to send the email.");
      if (cause instanceof AuthError && cause.status === 429) cooldown.start(cause.retryAfter);
    } finally { lock.current = false; setBusy(false); }
  }
  return <aside className="auth-notice" aria-label="Email verification"><p>Please verify your email address. You can keep browsing while you wait.</p><button className="auth-text-link" type="button" disabled={busy || cooldown.remaining > 0} onClick={() => void resend()}>{busy ? "Sending…" : cooldown.remaining ? `Resend in ${cooldown.remaining}s` : "Resend verification email"}</button><p role="status">{message}</p><p role="alert" className="auth-error">{error}</p></aside>;
}
