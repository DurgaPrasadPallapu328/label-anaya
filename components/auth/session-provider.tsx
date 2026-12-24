"use client";

import { createContext, startTransition, Suspense, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { authRequest, AuthError } from "@/lib/auth/client";
import type { Customer } from "@/lib/auth/types";

type Session = { user: Customer | null; status: "loading" | "authenticated" | "guest" | "error"; error: string; destination: string | null };
type SessionContext = Session & { refresh: () => Promise<void>; setCustomer: (user: Customer | null, destination?: string) => void };
const Context = createContext<SessionContext | null>(null);
const initialSession: Session = { user: null, status: "loading", error: "", destination: null };
const subscribeToHydration = () => () => {};

function NavigationCompletion({ arrived, destination }: { arrived: (pathname: string, changed: boolean) => void; destination: string | null }) {
  const pathname = usePathname();
  const previous = useRef(pathname);
  useEffect(() => {
    arrived(pathname, previous.current !== pathname);
    previous.current = pathname;
  }, [pathname, arrived, destination]);
  return null;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>(initialSession);
  const generation = useRef(0);
  const pending = useRef<Promise<void> | null>(null);
  const recheck = useRef(false);
  const channel = useRef<BroadcastChannel | null>(null);
  const refresh = useCallback(function refreshSession(): Promise<void> {
    if (pending.current) return pending.current;
    const version = generation.current;
    const task = authRequest("me").then(result => {
      if (generation.current === version && result.user) startTransition(() => setSession({ user: result.user!, status: "authenticated", error: "", destination: null }));
    }).catch((cause: unknown) => {
      if (generation.current !== version) return;
      startTransition(() => {
        if (cause instanceof AuthError && cause.status === 401) setSession(previous => ({ user: null, status: "guest", error: "", destination: previous.destination }));
        else setSession(previous => ({ ...previous, status: previous.user ? "authenticated" : "error", error: cause instanceof Error ? cause.message : "Unable to check your session." }));
      });
    }).finally(() => {
      if (pending.current !== task) return;
      pending.current = null;
      // A cross-tab mutation makes the old read stale. Coalesce all such
      // notifications into one fresh read after it finishes, including cookies.
      if (recheck.current) { recheck.current = false; return refreshSession(); }
    });
    pending.current = task;
    return task;
  }, []);
  const setCustomer = useCallback((user: Customer | null, destination?: string) => {
    generation.current++;
    recheck.current = false;
    setSession({ user, status: user ? "authenticated" : "guest", error: "", destination: destination ?? null });
    channel.current?.postMessage("session-changed");
  }, []);
  const arrived = useCallback((pathname: string, changed: boolean) => {
    queueMicrotask(() => setSession(previous => previous.destination && (changed || previous.destination === pathname) ? { ...previous, destination: null } : previous));
  }, []);
  useEffect(() => {
    if (!session.destination) return;
    // Navigation can fail or be interrupted. Never suppress guest protection
    // indefinitely when the requested destination cannot commit.
    const timer = window.setTimeout(() => setSession(previous => ({ ...previous, destination: null })), 10_000);
    return () => window.clearTimeout(timer);
  }, [session.destination]);

  useEffect(() => {
    const expired = () => {
      generation.current++;
      recheck.current = false;
      setSession({ user: null, status: "guest", error: "", destination: null });
    };
    // A focus notification alone is not a return to the storefront. Remember
    // departures so field focus and duplicate browser events cannot revalidate.
    let away = document.visibilityState === "hidden" || !document.hasFocus();
    const resume = () => {
      if (!away || document.visibilityState !== "visible") return;
      away = false;
      void refresh();
    };
    const blur = (event: FocusEvent) => { if (event.target === window) away = true; };
    const focus = (event: FocusEvent) => { if (event.target === window) resume(); };
    const visible = () => {
      if (document.visibilityState === "hidden") away = true;
      else resume();
    };
    const restored = (event: PageTransitionEvent) => {
      // Mount handles normal loads. Only a bfcache restore needs another check.
      if (event.persisted) { away = false; void refresh(); }
    };
    const changed = () => {
      generation.current++;
      if (pending.current) recheck.current = true;
      void refresh();
    };
    if (typeof BroadcastChannel !== "undefined") {
      channel.current = new BroadcastChannel("label-anaya:customer-session");
      channel.current.onmessage = changed;
    }
    window.addEventListener("label-anaya:session-expired", expired);
    window.addEventListener("blur", blur);
    window.addEventListener("focus", focus);
    window.addEventListener("pageshow", restored);
    document.addEventListener("visibilitychange", visible);
    void refresh();
    return () => {
      window.removeEventListener("label-anaya:session-expired", expired);
      window.removeEventListener("blur", blur);
      window.removeEventListener("focus", focus);
      window.removeEventListener("pageshow", restored);
      document.removeEventListener("visibilitychange", visible);
      channel.current?.close();
      channel.current = null;
    };
  }, [refresh]);
  return <Context.Provider value={{ ...session, refresh, setCustomer }}><Suspense fallback={null}><NavigationCompletion arrived={arrived} destination={session.destination} /></Suspense>{children}</Context.Provider>;
}

export function useSession() {
  const session = useContext(Context);
  // Streamed consumers can hydrate after /me resolves. Their hydration render
  // must still match the server's loading markup before reading current context.
  const hydrated = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  if (!session) throw new Error("Customer session provider is missing.");
  return hydrated ? session : { ...session, ...initialSession };
}
