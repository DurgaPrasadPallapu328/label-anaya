"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { invalidateReviews, reviewsApi, ReviewError, reviewValidation } from "@/lib/reviews/client";
import type { OrderItem } from "@/lib/checkout/service";

const button = "min-h-11 rounded-md bg-olive px-5 py-2 text-white disabled:opacity-50";
const field = "mt-1 block w-full rounded-md border border-olive/30 bg-white p-3";

function Photo({ file, remove }: { file: File; remove: () => void }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    ref.current!.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <div>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img ref={ref} alt="Selected review photo" className="size-20 rounded-lg object-cover"/>
    <button type="button" className="py-2 text-sm underline" onClick={remove}>Remove</button>
  </div>;
}

function ReviewForm({ item, close, done }: { item: OrderItem; close: () => void; done: (message: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const lock = useRef(false);
  const uploads = useRef(new Map<File,string>());
  const [files,setFiles] = useState<File[]>([]);
  const [rating,setRating] = useState(0);
  const [error,setError] = useState("");
  const [progress,setProgress] = useState("");
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title") ?? "").trim();
    const comment = String(form.get("comment") ?? "").trim();
    const fit = form.get("fit");
    const invalid = reviewValidation(rating,comment,title);
    if (invalid) { setError(invalid); return; }
    lock.current = true;
    setError("");
    try {
      const imageIds: string[] = [];
      for (const file of files) {
        let id = uploads.current.get(file);
        if (!id) {
          setProgress("Uploading photo " + (imageIds.length + 1) + " of " + files.length + "…");
          const data = new FormData();
          data.set("image",file);
          const result = await reviewsApi<{ image: {id:string} }>("users/reviews/images",data);
          id = result.image.id;
          uploads.current.set(file,id);
        }
        imageIds.push(id);
      }
      setProgress("Submitting…");
      await reviewsApi("products/" + item.productId + "/reviews", {
        orderItemId: item.id, rating, comment, ...(title && { title }), ...(fit && { fit }), imageIds,
      });
      done("Thank you for your review!");
    } catch (cause) {
      if (cause instanceof ReviewError && cause.code === "ALREADY_REVIEWED") done(cause.message);
      else {
        if (cause instanceof ReviewError && cause.code === "INVALID_REVIEW_IMAGES") uploads.current.clear();
        setError(cause instanceof ReviewError ? cause.message : "Check your connection and try again.");
      }
    } finally { lock.current = false; setProgress(""); }
  }

  return <dialog ref={dialog} className="fixed inset-0 m-auto max-h-none w-[min(94vw,36rem)] max-w-none overflow-hidden rounded-2xl bg-cream text-inherit shadow-xl"
    aria-label="Write a review" onCancel={e => { e.preventDefault(); if (!lock.current) close(); }}>
    <form onSubmit={submit} className="flex max-h-[92dvh] flex-col text-left text-base">
      <div className="flex items-center justify-between gap-3 border-b border-olive/15 px-4 py-3 sm:px-6">
        <h2 className="text-xl text-olive sm:text-2xl">Write a review</h2>
        <button type="button" disabled={!!progress} aria-label="Close review form" className="size-11 rounded-full bg-olive/10 text-2xl text-olive hover:bg-olive/20" onClick={close}>&times;</button>
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
        <fieldset disabled={!!progress} className="min-w-0 space-y-4">
          <p className="wrap-anywhere rounded-lg bg-peach px-3 py-2 text-olive"><strong>{item.name}</strong>{item.size && " · Size " + item.size}</p>
          <fieldset className="min-w-0"><legend>How would you rate this product?</legend>
            <div className="flex">{[1,2,3,4,5].map(n => <label key={n} className="cursor-pointer">
              <input type="radio" className="peer sr-only" name="rating" value={n} aria-label={n + " out of 5 stars"} checked={n === rating} onChange={() => setRating(n)}/>
              <span aria-hidden="true" className={"grid size-11 place-items-center text-3xl peer-focus-visible:outline " + (rating >= n ? "text-amber-700" : "text-stone-500")}>{rating >= n ? "★" : "☆"}</span>
            </label>)}</div>
          </fieldset>
          <label className="block">Title (optional)<input name="title" maxLength={100} className={field}/></label>
          <label className="block">Your review<textarea className={field} name="comment" required rows={4} maxLength={2000} placeholder="Tell us about the fabric, fit or quality (at least 10 characters)."/></label>
          <label className="block">How did it fit?<select name="fit" className={field}>
            <option value="">Optional</option><option value="small">Runs small</option><option value="perfect">True to size</option><option value="large">Runs large</option>
          </select></label>
          <label className="block">Add photos (optional)
            <input className="my-2 block min-w-0 w-full max-w-full text-sm file:mr-2 file:rounded-md file:border file:border-olive/30 file:p-2" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={event => {
              const next = [...files,...Array.from(event.target.files ?? [])];
              event.target.value = "";
              if (next.length > 3 || next.some(f => !f.size || f.size > 5242880 || !["image/jpeg","image/png","image/webp"].includes(f.type))) {
                setError("Select up to 3 JPEG, PNG or WebP photos, 5 MB each."); return;
              }
              setFiles(next); setError("");
            }}/><span className="text-sm text-muted">Up to 3 JPEG, PNG or WebP photos, 5 MB each.</span>
          </label>
          <div className="flex flex-wrap gap-3 empty:hidden">{files.map((file,i) => <Photo key={i} file={file} remove={() => setFiles(files.filter(f => f !== file))}/>)}</div>
          <p className="text-sm text-muted">Your first name, review and photos may appear publicly. You can submit one review per product per order. You cannot edit or delete a submitted review.</p>
          {error && <p role="alert" className="text-red-800">{error}</p>}
          <button type="submit" className={button + " w-full"}>{progress || "Submit Review"}</button>
        </fieldset>
      </div>
    </form>
  </dialog>;
}

export function OrderReview({ item, onSubmitted }: { item: OrderItem; onSubmitted: () => void }) {
  const [open,setOpen] = useState(false);
  const [submitted,setSubmitted] = useState(false);
  const [message,setMessage] = useState("");
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 4000);
    return () => window.clearTimeout(timer);
  }, [message]);
  if (item.reviewStatus === "deleted") return null;
  if (!item.canReview && !item.hasReviewed && !submitted) return null;
  return <div className="mt-4">
    {message && <p role="status" className="fixed bottom-6 left-1/2 z-50 w-max max-w-[90vw] -translate-x-1/2 rounded-lg bg-olive px-5 py-3 text-center text-white shadow-lg">{message}</p>}
    {submitted || item.hasReviewed ? <p>
      Review Submitted
    </p> : <button type="button" className={button} onClick={() => setOpen(true)}>Write a Review</button>}
    {open && <ReviewForm item={item} close={() => setOpen(false)} done={text => {
      setMessage(text);
      setSubmitted(true);
      setOpen(false);
      invalidateReviews(item.productId);
      onSubmitted();
    }}/>}
  </div>;
}
