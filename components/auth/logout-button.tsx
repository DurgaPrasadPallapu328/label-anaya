"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { authRequest, AuthError } from "@/lib/auth/client";
import { useSession } from "./session-provider";

export function LogoutButton({ className = "auth-text-link", children }: { className?: string; children?: React.ReactNode }) {
  const router = useRouter();
  const { setCustomer } = useSession();
  const lock = useRef(false);
  const button = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const panel = dialog.current;
    if (!confirming || !panel) return;
    panel.showModal();
    cancel.current?.focus({ preventScroll: true });
    return () => { panel.close(); };
  }, [confirming]);

  function signedOut() {
    dialog.current?.close();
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
  return <>
    <button ref={button} type="button" disabled={busy} aria-haspopup="dialog" onClick={() => { setError(""); setConfirming(true); }} className={className}>{busy ? "Logging out…" : children ?? "Logout"}</button>
    {confirming && createPortal(
      <dialog ref={dialog} className="auth-logout-dialog" aria-labelledby={titleId} aria-describedby={descriptionId} aria-busy={busy}
        onClose={() => { if (!dialog.current?.open) setConfirming(false); }}
        onCancel={event => { if (lock.current) event.preventDefault(); }}
        onClick={event => { if (event.target === event.currentTarget && !lock.current) dialog.current?.close(); }}
        onKeyDown={event => {
          if (event.key !== "Tab") return;
          if (lock.current) event.preventDefault();
          else if (event.shiftKey && document.activeElement === cancel.current) {
            event.preventDefault(); confirm.current?.focus();
          } else if (!event.shiftKey && document.activeElement === confirm.current) {
            event.preventDefault(); cancel.current?.focus();
          }
        }}>
        <div className="auth-logout-content">
          <h2 id={titleId}>Sign out?</h2>
          <p id={descriptionId}>Are you sure you want to sign out of your account?</p>
          {error && <p role="alert" className="auth-error">{error}</p>}
          <div className="auth-logout-actions">
            <button ref={cancel} type="button" disabled={busy} className="auth-logout-cancel" onClick={() => dialog.current?.close()}>Cancel</button>
            <button ref={confirm} type="button" disabled={busy} className="auth-button" onClick={() => void logout()}>{busy ? "Signing out…" : "Sign Out"}</button>
          </div>
        </div>
      </dialog>, document.body,
    )}
  </>;
}
