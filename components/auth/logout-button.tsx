"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { authRequest, AuthError } from "@/lib/auth/client";
import { useSession } from "./session-provider";

export function LogoutButton({ className = "auth-text-link", children }: { className?: string; children?: React.ReactNode }) {
  const router = useRouter();
  const { setCustomer } = useSession();
  const lock = useRef(false);
  const button = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function signedOut() {
    button.current?.closest<HTMLDialogElement>("dialog")?.close();
    setCustomer(null, "/"); router.replace("/");
  }
  async function logout() {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      await authRequest("logout");
      signedOut();
    } catch (cause) {
      if (cause instanceof AuthError && cause.status === 401) signedOut();
      else setError("We could not confirm that you were signed out. Your session may still be active. Please try logging out again.");
    } finally { lock.current = false; setBusy(false); }
  }
  return <><button ref={button} type="button" disabled={busy} onClick={() => void logout()} className={className}>{busy ? "Logging out…" : children ?? "Logout"}</button>{error && <p role="alert" className="auth-error">{error}</p>}</>;
}
