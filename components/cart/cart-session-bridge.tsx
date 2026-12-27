"use client";
import { useEffect } from "react";
import { useSession } from "@/components/auth/session-provider";
import { cartActions } from "@/lib/cart/store";
export function CartSessionBridge() {
  const { user, status } = useSession();
  useEffect(() => { if (status === "authenticated") void cartActions.setAccount(user?.id ?? null).catch(() => {}); else if (status === "guest") { void cartActions.setAccount(null); void cartActions.refreshCatalog(); } }, [status, user?.id]);
  useEffect(() => {
    function refresh() {
      if (document.visibilityState === "visible") cartActions.refreshStock();
    }
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);
  return null;
}
