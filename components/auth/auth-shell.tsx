import type { ReactNode } from "react";
import "./auth.css";

export function AuthShell({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <main id="main-content" className="auth-page"><section className="auth-card" aria-labelledby="auth-title">
    <p className="auth-eyebrow">LABEL ANAYA</p>
    <h1 id="auth-title">{title}</h1>
    {description && <p className="auth-description">{description}</p>}
    {children}
  </section></main>;
}
