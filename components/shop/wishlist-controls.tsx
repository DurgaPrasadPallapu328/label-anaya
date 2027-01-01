"use client";
import { useEffect } from "react";
import { prepareWishlistFeedback } from "./wishlist-feedback";
import { useSession } from "@/components/auth/session-provider";
import { connectWishlist, fetchWishlist, movedToBagNotice, notifyWishlist, toggleWishlist, useWishlist } from "@/lib/wishlist";

export function WishlistBridge() {
  const { status, user } = useSession();
  const { error, notice } = useWishlist();
  const owner = status === "guest" ? "guest" : user?.id || "";
  useEffect(() => {
    connectWishlist(owner);
    function sync(event: StorageEvent) {
      if (owner === "guest" && (!event.key || event.key === "label-anaya:wishlist:v1")) void fetchWishlist();
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [owner]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notifyWishlist(""), 2600);
    return () => clearTimeout(timer);
  }, [notice]);
  if (!error && !notice) return null;
  if (!error && notice === movedToBagNotice) return (
    <div role="status" className="wishlist-transfer-toast">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none">
        <circle cx="10" cy="10" r="10" fill="currentColor" />
        <path d="m5.8 10 2.8 2.8 5.6-5.6" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {notice}
    </div>
  );
  return <div role={error ? "alert" : "status"} className="fixed bottom-6 left-1/2 z-[80] w-max max-w-[80vw] -translate-x-1/2 rounded-lg bg-olive px-5 py-3 text-white shadow-lg">
    {error || notice} {error && <button className="underline" onClick={() => void fetchWishlist()}>Refresh</button>}
  </div>;
}

export function WishlistHeart({ id, name, className = "" }: { id: string; name: string; className?: string }) {
  const { ids, ready, busy } = useWishlist();
  const saved = ids.has(id);
  return <button type="button" disabled={!ready || busy} aria-pressed={saved}
    aria-label={saved ? "Remove " + name + " from wishlist" : "Add " + name + " to wishlist"}
    onClick={event => void toggleWishlist(id, saved ? undefined : prepareWishlistFeedback(event.currentTarget))}
    className={"wishlist-heart flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-olive shadow-sm hover:bg-cream aria-pressed:text-[#6a2438] " + className}>
    <svg viewBox="0 0 24 24" className="size-5" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" /></svg>
  </button>;
}
