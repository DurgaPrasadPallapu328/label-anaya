"use client";

import Link from "next/link";
import { useSession } from "./session-provider";
import { LogoutButton } from "./logout-button";
import { VerificationReminder } from "./verification-reminder";

export function AccountDetails() {
  const { user } = useSession();
  if (!user) return null;
  return <><p className="auth-description">Hello, {user.firstName}. Welcome to your Anaya account.</p><VerificationReminder /><dl className="auth-account-details">
    <div><dt>Name</dt><dd>{[user.firstName, user.lastName].filter(Boolean).join(" ")}</dd></div>
    <div><dt>Customer code</dt><dd>{user.userCode}</dd></div>
    <div><dt>Email</dt><dd>{user.email}</dd></div>
    <div><dt>Phone</dt><dd>{user.phone || "Not provided"}</dd></div>
    <div><dt>Email verification</dt><dd>{user.emailVerified ? "Verified" : "Not yet verified"}</dd></div>
  </dl><div className="auth-account-actions"><Link href="/account/profile" className="auth-text-link">Edit profile</Link><Link href="/account/addresses" className="auth-text-link">Addresses</Link><Link href="/account/orders" className="auth-text-link">My Orders</Link><Link href="/account/change-password" className="auth-text-link">Change Password</Link><LogoutButton /></div></>;
}
