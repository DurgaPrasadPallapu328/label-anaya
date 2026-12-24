"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AuthForm } from "./auth-form";

// Capture only after mounting. Neither prefetch nor server rendering consumes a link.
// The ref retains the value through Strict Mode's effect replay, only in memory.
export function TokenScreen({ action }: { action: "reset-password" | "verify-email" }) {
  const captured = useRef<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    if (captured.current === null) {
      const url = new URL(window.location.href);
      captured.current = url.searchParams.get("token") ?? "";
      url.searchParams.delete("token");
      url.hash = "";
      if (window.location.search.includes("token") || window.location.hash) window.history.replaceState(window.history.state, "", url.pathname + url.search);
    }
    // Defer the state notification; the URL is cleaned immediately in this effect.
    const value = captured.current;
    queueMicrotask(() => {
      // Let Next install its native-history wrapper before synchronizing the
      // clean canonical URL. Passing its internal state would bypass that sync.
      const clean = new URL(window.location.href);
      clean.searchParams.delete("token");
      clean.hash = "";
      window.history.replaceState(null, "", clean.pathname + clean.search);
      setToken(value);
    });
  }, []);
  if (token === null) return <p className="auth-notice" role="status">Preparing your secure link…</p>;
  if (!/^[a-f0-9]{64}$/.test(token)) return <><p role="alert" className="auth-notice">This link is missing or invalid. Please request a new one.</p><nav className="auth-links" aria-label="Link recovery">{action === "reset-password" ? <Link href="/forgot-password">Request a new reset link</Link> : <Link href="/account">Sign in to resend verification</Link>}<Link href="/login">Sign in</Link></nav></>;
  return <AuthForm action={action} token={token} />;
}
