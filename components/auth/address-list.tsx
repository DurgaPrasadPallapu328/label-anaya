"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { AuthError, deleteAddress, listAddresses, setDefaultAddress } from "@/lib/auth/client";
import type { Address } from "@/lib/auth/types";

const typeLabel = { home: "Home", work: "Work", other: "Other" };

export function AddressList() {
  const [addresses, setAddresses] = useState<Address[] | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<Address | null>(null);
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  async function load() {
    const result = await listAddresses();
    setAddresses(result.addresses);
    setError("");
  }

  useEffect(() => {
    let cancelled = false;
    listAddresses().then(result => {
      if (cancelled) return;
      setAddresses(result.addresses);
      setError("");
    }).catch(cause => {
      if (!cancelled) setError(cause instanceof AuthError ? cause.message : "Unable to load your addresses. Please try again.");
    });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    const panel = dialog.current;
    if (!panel) return;
    if (pending && !panel.open) { panel.showModal(); cancel.current?.focus({ preventScroll: true }); }
    else if (!pending && panel.open) panel.close("cancel");
  }, [pending]);

  async function makeDefault(id: string) {
    if (busy) return;
    setBusy(true); setError("");
    try { await setDefaultAddress(id); await load(); }
    catch (cause) { setError(cause instanceof AuthError ? cause.message : "Unable to update the default address. Please try again."); }
    finally { setBusy(false); }
  }

  async function confirmDelete() {
    if (!pending || busy) return;
    setBusy(true); setError("");
    try { await deleteAddress(pending.id); setPending(null); await load(); }
    catch (cause) { setError(cause instanceof AuthError ? cause.message : "Unable to delete this address. Please try again."); }
    finally { setBusy(false); }
  }

  if (!addresses && !error) return <p role="status" className="auth-notice">Loading your addresses…</p>;

  return <>
    {error && !pending && <p role="alert" className="auth-error">{error}</p>}
    <p className="auth-links"><Link href="/account/addresses/new" className="auth-button">Add address</Link></p>
    {addresses && !addresses.length && <p className="auth-notice" role="status">No delivery addresses yet.</p>}
    {addresses && addresses.length > 0 && <ul className="auth-address-list">
      {addresses.map(address => <li key={address.id} className="auth-address-card">
        {address.isDefault && <p className="auth-address-badge">Default</p>}
        <p><strong>{typeLabel[address.addressType]} · {address.recipientName}</strong></p>
        <p>{address.phone}</p>
        <p>{address.addressLine1}</p>
        {address.addressLine2 && <p>{address.addressLine2}</p>}
        {address.landmark && <p>{address.landmark}</p>}
        <p>{address.city}, {address.state} {address.postalCode}</p>
        <div className="auth-account-actions">
          <Link href={`/account/addresses/${address.id}`} className="auth-text-link">Edit</Link>
          {!address.isDefault && <button type="button" className="auth-text-link" disabled={busy} onClick={() => void makeDefault(address.id)}>Set as default</button>}
          <button type="button" className="auth-text-link" disabled={busy} onClick={() => setPending(address)}>Delete</button>
        </div>
      </li>)}
    </ul>}
    <nav className="auth-links" aria-label="Account options"><Link href="/account">Back to My Account</Link></nav>
    <dialog ref={dialog} className="auth-address-dialog" aria-labelledby={titleId} onClose={() => { if (!dialog.current?.open) setPending(null); }}>
      <h2 id={titleId}>Delete this address?</h2>
      <p>This removes the saved delivery address from your account.</p>
      {error && pending && <p role="alert" className="auth-error">{error}</p>}
      <div className="auth-account-actions">
        <button ref={cancel} type="button" className="auth-text-link" onClick={() => dialog.current?.close("cancel")}>Cancel</button>
        <button type="button" className="auth-button" disabled={busy} onClick={() => void confirmDelete()}>Delete</button>
      </div>
    </dialog>
  </>;
}
