"use client";

import { useId, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";

type Props = { name: string; slug: string; compact?: boolean; overlay?: boolean };

export function ProductShare({ name, slug, compact, overlay }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const heading = useId();
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState("");

  async function share() {
    const link = new URL("/products/" + encodeURIComponent(slug), window.location.origin).href;
    const data = { title: name + " | Label Anaya", url: link };
    try {
      if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
        await navigator.share(data);
        return;
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
    }
    setMessage("");
    setUrl(link);
    dialog.current?.showModal();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Product link copied");
    } catch {
      field.current?.select();
      setMessage("Select Copy on your device to copy the highlighted link.");
    }
  }

  return <>
    {/* Form extensions can add fdprocessedid before React hydrates this control. */}
    <button suppressHydrationWarning type="button" aria-label={`Share ${name}`} title="Share product" onClick={share}
      className={overlay ? "absolute right-0 top-11 z-10 grid size-11 place-items-center rounded-full text-white hover:bg-white/80 hover:text-olive sm:right-1 sm:top-12 [&>svg]:drop-shadow-md sm:[&>svg]:size-6"
        : compact ? "grid size-11 shrink-0 place-items-center rounded-md border border-olive/25 hover:bg-peach"
        : "inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-olive/30 px-3 text-sm font-medium text-olive hover:bg-peach"}>
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/>
        <path d="M8.6 10.5 15.4 6.5M8.6 13.5l6.8 4"/>
      </svg>
      {!compact && !overlay && <span className="hidden sm:inline">Share</span>}
    </button>
    <dialog ref={dialog} aria-labelledby={heading}
      className="fixed inset-0 m-auto w-[92%] max-w-md rounded-2xl bg-cream p-5 text-left text-foreground shadow-xl backdrop:bg-black/40"
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div>
        <header className="flex items-center justify-between">
          <h2 id={heading} className="text-2xl text-olive">Share product</h2>
          <button type="button" aria-label="Close sharing" onClick={() => dialog.current?.close()}
            className="grid size-11 place-items-center rounded-full hover:bg-peach"><Icon name="close" className="size-5" /></button>
        </header>
        <p className="my-3 break-words text-base">{name}</p>
        <input ref={field} readOnly aria-label="Product link" value={url} onFocus={event => event.target.select()}
          className="w-full rounded-md border border-olive/30 bg-white p-3 text-base" />
        <div className="mt-4 grid grid-cols-2 gap-3 text-center text-base">
          <button type="button" onClick={copy} className="min-h-11 rounded-md bg-olive text-white hover:bg-olive-dark">Copy link</button>
          <a href={`https://wa.me/?text=${encodeURIComponent(name + " | Label Anaya\n" + url)}`} target="_blank" rel="noopener noreferrer"
            className="grid min-h-11 place-items-center rounded-md border border-olive text-olive hover:bg-peach">WhatsApp</a>
        </div>
        <p role="status" className="text-sm text-olive not-empty:mt-3">{message}</p>
      </div>
    </dialog>
  </>;
}
