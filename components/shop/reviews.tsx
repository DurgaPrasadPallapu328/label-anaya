"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useSession } from "@/components/auth/session-provider";
import { reviewsApi, ReviewError, reviewRevision, subscribeReviews, type Review, type ReviewPage } from "@/lib/reviews/client";

const control = "min-h-11 rounded-md border border-olive/30 bg-cream px-3 text-olive disabled:opacity-50";
const fitLabels: Record<string,string> = { small: "Runs small", perfect: "True to size", large: "Runs large" };

function Stars({ value }: { value: number }) {
  return <span role="img" aria-label={value + " out of 5 stars"} className="whitespace-nowrap tracking-wider text-amber-700">
    {[1,2,3,4,5].map(n => <span key={n}>{n <= Math.round(value) ? "★" : "☆"}</span>)}
  </span>;
}

function Photos({ photos, refresh }: { photos: Review["images"]; refresh: () => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [index,setIndex] = useState(0);
  const [failed,setFailed] = useState(false);
  function image(n: number, large = false) {
    // Private signed links expire and cannot go through the public image optimizer.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photos[n].url} referrerPolicy="no-referrer" loading="lazy" alt={"Review photo " + (n+1)}
      onError={() => { setFailed(true); refresh(); }} className={large ? "mx-auto max-h-[72dvh] object-contain" : "size-20 rounded-lg object-cover"}/>;
  }
  return <div className="mt-3 flex flex-wrap gap-2">
    {photos.map((photo,n) => <button key={photo.id} type="button" onClick={() => { setIndex(n); modal.current?.showModal(); }}>{image(n)}</button>)}
    {failed && <button type="button" className="underline" onClick={refresh}>Reload photos</button>}
    <dialog ref={modal} aria-label="Review photos" className="fixed inset-0 m-auto max-h-[95dvh] w-[min(94vw,46rem)] rounded-xl bg-cream p-4 backdrop:bg-black/60">
      <div className="mb-3 flex items-center justify-between">Photo {index+1} of {photos.length}<button className={control} onClick={() => modal.current?.close()}>Close</button></div>
      {photos[index] && image(index,true)}
      {photos.length > 1 && <div className="mt-3 flex justify-between">
        <button className={control} disabled={!index} onClick={() => setIndex(index-1)}>Previous</button>
        <button className={control} disabled={index >= photos.length-1} onClick={() => setIndex(index+1)}>Next</button>
      </div>}
    </dialog>
  </div>;
}

function ReviewCard({ review, mine, refresh }: { review: Review; mine: boolean; refresh: () => void }) {
  return <article className="space-y-2 border-t border-olive/20 py-5 wrap-anywhere">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <strong>{mine ? review.productName : review.customerName}</strong>
      {!mine && review.isMine === true && <span className="rounded-full bg-peach px-3 py-1 text-sm text-olive">Your Review</span>}
      {mine ? <span className="rounded-full bg-peach px-3 py-1 text-sm capitalize">{review.status}</span> :
        review.verifiedPurchase && <span className="text-sm text-olive">✓ Verified purchase</span>}
      <time dateTime={review.createdAt} className="text-sm text-muted">{new Date(review.createdAt).toLocaleDateString("en-IN",{ dateStyle:"medium" })}</time>
    </div>
    <div className="flex flex-wrap items-center gap-3"><Stars value={review.rating}/><strong>{review.title}</strong></div>
    <p className="whitespace-pre-wrap">{review.comment}</p>
    <p className="text-sm text-muted">{[review.size && "Size " + review.size, review.fit && fitLabels[review.fit]].filter(Boolean).join(" · ")}</p>
    {!!review.images?.length && <Photos key={review.images[0].url} photos={review.images} refresh={refresh}/>}
    {mine && review.rejectionReason && <p className="rounded-lg bg-peach p-3">Reason for rejection: {review.rejectionReason}</p>}
    {mine && review.orderId && <Link className="inline-block text-olive underline" href={"/account/orders/" + encodeURIComponent(review.orderId)}>View order</Link>}
  </article>;
}

export function MyReviews() {
  return <Reviews/>;
}

export function Reviews({ productId }: { productId?: string }) {
  const { user, status } = useSession();
  const version = useSyncExternalStore(subscribeReviews, () => reviewRevision(productId), () => 0);
  if (status === "loading") return <p role="status">Loading reviews…</p>;
  if (!productId && !user) return null;
  // Changing the viewer unmounts old cards and cancels their in-flight request.
  const key = JSON.stringify([status, user?.id, productId, version]);
  return <ReviewList key={key} productId={productId}/>;
}

function ReviewList({ productId }: { productId?: string }) {
  const [filters,setFilters] = useState({ rating:"", sort:"newest", photos:false, page:1 });
  const [revision,setRevision] = useState(0);
  const [result,setResult] = useState<{ path:string; data?:ReviewPage; error?:string }>();
  const retryAt = useRef(0);
  const { rating,sort,photos,page } = filters;
  const params = new URLSearchParams({ page:String(page),limit:"5",sort });
  if (rating) params.set("rating",rating);
  if (photos) params.set("withPhotos","true");
  const path = (productId ? "products/" + productId + "/reviews" : "users/reviews") + "?" + params;
  const data = result?.path === path ? result.data : undefined;
  const error = result?.path === path ? result.error : undefined;
  const summary = data?.summary;
  useEffect(() => {
    const controller = new AbortController();
    void reviewsApi<ReviewPage>(path,undefined,controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ path,data });
    }).catch(cause => {
      if (!controller.signal.aborted) setResult({ path,error:cause instanceof ReviewError ? cause.message : "Could not load reviews." });
    });
    const timer = setTimeout(() => setRevision(v => v+1),14*60*1000);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [path,revision]);
  function refreshPhoto() {
    if (Date.now() < retryAt.current) return;
    retryAt.current = Date.now()+30000;
    setRevision(v => v+1);
  }
  return <section id="reviews" className="my-8 scroll-mt-28 space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      {productId ? <h2 className="text-2xl text-olive">Customer reviews</h2> : <h1 className="text-3xl text-olive">My Reviews</h1>}
      <Link href="/account/orders" className="text-olive underline">Review a delivered purchase</Link>
    </div>
    {summary && summary.reviewCount > 0 && summary.averageRating !== null && <div className="grid items-center gap-6 rounded-xl bg-peach p-5 sm:grid-cols-[1fr_2fr]">
      <div className="text-center"><p className="text-4xl text-olive">{Number(summary.averageRating).toFixed(1)} <span className="text-lg">/ 5</span></p>
        <Stars value={Number(summary.averageRating)}/><p>{summary.reviewCount} {summary.reviewCount === 1 ? "review" : "reviews"}</p>
      </div>
      <div>{[5,4,3,2,1].map(n => <div key={n} className="flex items-center gap-3 py-1 text-sm">
        <span>{n} ★</span><progress aria-label={n+" star reviews"} className="h-2 min-w-0 flex-1 accent-olive" value={summary.breakdown[n]} max={summary.reviewCount}/><span>{summary.breakdown[n]}</span>
      </div>)}</div>
    </div>}
    <div className="flex flex-wrap items-center gap-3">
      <select className={control} aria-label="Filter rating" value={rating} onChange={e => setFilters({...filters,page:1,rating:e.target.value})}>
        <option value="">All ratings</option>{[5,4,3,2,1].map(n => <option key={n} value={n}>{n} {n === 1 ? "star" : "stars"}</option>)}
      </select>
      <select className={control} aria-label="Sort reviews" value={sort} onChange={e => setFilters({...filters,page:1,sort:e.target.value})}>
        <option value="newest">Newest first</option><option value="highest">Highest rating</option><option value="lowest">Lowest rating</option>
      </select>
      <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-olive" checked={photos} onChange={e => setFilters({...filters,page:1,photos:e.target.checked})}/>With photos</label>
    </div>
    {error ? <p role="alert">{error} <button className={control} onClick={() => {setResult(undefined);setRevision(v => v+1);}}>Retry</button></p> :
      !data ? <p role="status" className="rounded-xl bg-peach p-5 motion-safe:animate-pulse">Loading reviews…</p> :
      !data.reviews.length ? <p>{photos || rating ? "No reviews match these filters." : productId ? "No reviews yet. Be the first to share your experience." : "You haven’t submitted any reviews yet."}</p> :
      <div>{data.reviews.map(review => <ReviewCard key={review.id} review={review} mine={!productId} refresh={refreshPhoto}/>)}</div>}
    {data && data.pagination.totalPages > 1 && <div className="flex flex-wrap items-center justify-center gap-3">
      <button className={control} disabled={page <= 1} onClick={() => setFilters({...filters,page:page-1})}>Previous</button>
      <span>{page} / {data.pagination.totalPages} · {data.pagination.total} results</span>
      <button className={control} disabled={page >= data.pagination.totalPages} onClick={() => setFilters({...filters,page:page+1})}>Next</button>
    </div>}
  </section>;
}
