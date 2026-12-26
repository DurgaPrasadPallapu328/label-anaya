"use client";

import Link from "next/link";
import { useSession } from "./session-provider";
import { VerificationReminder } from "./verification-reminder";

export function AccountDetails() {
  const { user } = useSession();
  if (!user) return null;
  return <><p className="auth-description">Hello, {user.firstName}. Welcome to your Anaya account.</p><dl className="auth-account-details">
    <div><dt>Name</dt><dd>{[user.firstName, user.lastName].filter(Boolean).join(" ")}</dd></div>
    <div><dt>Customer code</dt><dd>{user.userCode}</dd></div>
    <div><dt>Email</dt><dd className="auth-account-email"><span>{user.email}</span><VerificationReminder key={user.id} link /></dd></div>
    <div><dt>Phone</dt><dd>{user.phone || "Not provided"}</dd></div>
  </dl><div className="auth-account-actions auth-account-actions-split"><Link href="/account/profile" className="auth-text-link">Edit profile</Link><Link href="/account/change-password" className="auth-text-link">Change Password</Link></div></>;
}
