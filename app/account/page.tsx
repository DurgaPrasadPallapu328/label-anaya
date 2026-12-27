import "@/components/auth/auth.css";
import { AccountShortcuts } from "@/components/auth/account-shortcuts";
import { AccountDetails } from "@/components/auth/account-details";
import { SessionGuard } from "@/components/auth/session-guard";
export const metadata = { title: "My Account | Label Anaya" };
export default function Page() {
  return <main id="main-content" className="auth-page account-dashboard">
    <SessionGuard>
      <div className="grid gap-4 md:grid-cols-2 md:gap-6">
        <section className="auth-card" aria-labelledby="auth-title">
          <p className="auth-eyebrow">LABEL ANAYA</p>
          <h1 id="auth-title">My Account</h1>
          <AccountDetails />
        </section>
        <AccountShortcuts />
      </div>
    </SessionGuard>
  </main>;
}
