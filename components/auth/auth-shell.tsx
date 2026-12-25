import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import "./auth.css";

export function AuthShell({ title, description, children, variant = "card" }: { title: string; description?: string; children: ReactNode; variant?: "card" | "split" }) {
  const card = (
    <section className="auth-card" aria-labelledby="auth-title">
      <p className="auth-eyebrow">LABEL ANAYA</p>
      <h1 id="auth-title">{title}</h1>
      {description && <p className="auth-description">{description}</p>}
      {children}
    </section>
  );

  if (variant !== "split") {
    return <main id="main-content" className="auth-page">{card}</main>;
  }

  return (
    <main id="main-content" className="auth-page auth-page-split">
      <aside className="auth-split-brand">
        <Link href="/" className="auth-split-logo" aria-label="Label Anaya — Home">
          <Image src="/images/anaya-golden-monogram.png" alt="" width={1221} height={1288} sizes="48px" />
          <span>Anaya</span>
        </Link>
        <div className="auth-split-copy">
          <p className="auth-split-kicker">THE ANAYA EDIT</p>
          <p className="auth-split-heading">Thoughtfully made.<br />Made for you.</p>
          <p className="auth-split-text">Sign in to shop the collection, save your favourites, and follow every order.</p>
        </div>
        <p className="auth-split-footer">Label Anaya</p>
      </aside>
      <div className="auth-split-panel">{card}</div>
    </main>
  );
}
