"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AuthError, profileRequest } from "@/lib/auth/client";
import { changedProfile } from "@/lib/auth/profile";
import { useSession } from "./session-provider";
import { VerificationReminder } from "./verification-reminder";

export function AccountDetails() {
  const session = useSession();
  const user = session.user;
  const lock = useRef(false);
  const previousEmail = useRef(user?.email ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!user) return;
    setEmail(current => current.trim().toLowerCase() === previousEmail.current ? user.email : current);
    previousEmail.current = user.email;
  }, [user]);
  if (!user) return null;
  const current = user;
  const dirty = !current.emailVerified && email.trim().toLowerCase() !== current.email;

  async function saveEmail() {
    if (lock.current) return;
    const result = changedProfile(current, { firstName: current.firstName, lastName: current.lastName ?? "", phone: current.phone ?? "", email });
    setError(result.errors.email || result.errors.form || "");
    if (Object.keys(result.errors).length || result.unchanged) return;
    lock.current = true; setBusy(true);
    try {
      const saved = await profileRequest(result.data);
      session.setCustomer(saved.user);
      setEmail(saved.user.email);
    } catch (cause) {
      setError(cause instanceof AuthError ? cause.message : "Unable to complete your request. Please try again.");
    } finally { lock.current = false; setBusy(false); }
  }

  return <><p className="auth-description">Hello, {current.firstName}. Welcome to your Anaya account.</p><dl className="auth-account-details">
    <div><dt>Name</dt><dd>{[current.firstName, current.lastName].filter(Boolean).join(" ")}</dd></div>
    <div><dt>Customer code</dt><dd>{current.userCode}</dd></div>
    <div><dt>Email</dt><dd className="auth-account-email">
      {current.emailVerified
        ? <><span>{current.email}</span><VerificationReminder key={current.id} link /></>
        : <><input name="email" type="email" autoComplete="email" maxLength={254} value={email} disabled={busy} aria-label="Email" onChange={event => { setEmail(event.target.value); setError(""); }} /><VerificationReminder key={current.id} link />{dirty && <button type="button" className="auth-text-link" disabled={busy} onClick={() => void saveEmail()}>{busy ? "Saving…" : "Save email"}</button>}</>}
    </dd>{error && <p className="auth-error" role="alert">{error}</p>}</div>
    <div><dt>Phone</dt><dd>{current.phone || "Not provided"}</dd></div>
  </dl><div className="auth-account-actions auth-account-actions-split"><Link href="/account/profile" className="auth-text-link">Edit profile</Link><Link href="/account/reviews" className="auth-text-link">My Reviews</Link><Link href="/account/change-password" className="auth-text-link">Change Password</Link></div></>;
}
