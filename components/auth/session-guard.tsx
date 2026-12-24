"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "./session-provider";

export function SessionGuard({ children }: { children: ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (session.status === "guest" && !session.destination) router.replace(`/login?returnTo=${encodeURIComponent(pathname)}`);
  }, [session.status, session.destination, pathname, router]);
  if (session.status === "loading" || session.status === "guest") return <p role="status" className="auth-notice">Checking your session…</p>;
  if (session.status === "error") return <div className="auth-notice"><p role="alert">{session.error}</p><button type="button" className="auth-text-link" onClick={() => void session.refresh()}>Retry session check</button></div>;
  return <>{session.error && <p role="alert" className="auth-notice">{session.error} <button type="button" className="auth-text-link" onClick={() => void session.refresh()}>Retry</button></p>}{children}</>;
}
