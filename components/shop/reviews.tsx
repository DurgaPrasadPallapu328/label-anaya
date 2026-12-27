"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useSession } from "@/components/auth/session-provider";
import { reviewsApi, ReviewError, reviewRevision, subscribeReviews, type Review, type ReviewPage } from "@/lib/reviews/client";

const control = "min-h-11 rounded-md border border-olive/30 bg-cream px-3 text-olive disabled:opacity-50";
const fitLabels: Record<string,string> = { small: "Runs small", perfect: "True to size", large: "Runs large" };

function Stars({ value }: { value: number }) {
  return <span role="img" aria-label={value + " out of 5 stars"} className="whitespace-nowrap tracking-wider text-amber-700">
    <span className="relative inline-block">
      <span aria-hidden="true">{"\u2606".repeat(5)}</span>
      <span aria-hidden="true" className="absolute inset-0 overflow-hidden" style={{ width: value * 20 + "%" }}>{"\u2605".repeat(5)}</span>
    </span>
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
      onError={() => { setFailed(true); refresh(); }} className={large ? "h-full w-full object-contain" : "size-20 rounded-lg object-cover sm:h-[130px] sm:w-[110px]"}/>;
  }
  return <div className="shrink-0 space-y-2">
    <div className="flex gap-2">
      {photos.slice(0,2).map((photo,n) => <button key={photo.id} type="button" className="relative"
        onClick={() => { setIndex(n); modal.current?.showModal(); }}>
        {image(n)}
        {n === 1 && photos.length > 2 && <span className="absolute inset-0 grid place-items-center rounded-lg bg-black/50 text-xl font-semibold text-white">
          +{photos.length - 2}
        </span>}
      </button>)}
    </div>
    {failed && <button type="button" className="underline" onClick={refresh}>Reload photos</button>}
    <dialog ref={modal} aria-label="Review photos" className="fixed inset-0 m-auto max-h-none w-[min(94vw,38rem)] max-w-none overflow-hidden rounded-2xl bg-cream shadow-xl"
      onKeyDown={event => {
        if (event.key === "ArrowLeft") setIndex(i => Math.max(0,i-1));
        if (event.key === "ArrowRight") setIndex(i => Math.min(photos.length-1,i+1));
      }}>
      <div className="flex h-[min(92dvh,50rem)] flex-col gap-3 p-3 sm:gap-4 sm:p-5">
        <div className="flex items-center justify-between text-olive">
          <span className="pl-1 text-lg" aria-live="polite">Photo {index+1} of {photos.length}</span>
          <button type="button" aria-label="Close photo" className="size-11 rounded-full bg-olive/10 text-2xl hover:bg-olive/20" onClick={() => modal.current?.close()}>&times;</button>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden rounded-xl bg-peach">
          {photos[index] && image(index,true)}
        </div>
        {photos.length > 1 && <div className="grid grid-cols-2 gap-3">
          <button type="button" className={control} disabled={!index} onClick={() => setIndex(index-1)}>&larr; Previous</button>
          <button type="button" className="min-h-11 rounded-md bg-olive text-white disabled:opacity-50" disabled={index >= photos.length-1} onClick={() => setIndex(index+1)}>Next &rarr;</button>
        </div>}
      </div>
    </dialog>
  </div>;
}

function ReviewCard({ review, refresh }: { review: Review; refresh: () => void }) {
  return <article className="flex flex-col gap-3 border-t border-olive/20 py-5 sm:flex-row sm:items-center sm:gap-5">
    <div className="min-w-0 flex-1 space-y-2 wrap-anywhere">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <strong>{review.customerName}</strong>
        {review.isMine === true && <span className="rounded-full bg-peach px-3 py-1 text-sm text-olive">Your Review</span>}
        {review.verifiedPurchase && <span className="text-sm text-olive">✓ Verified purchase</span>}
        <time dateTime={review.createdAt} className="text-sm text-muted">{new Date(review.createdAt).toLocaleDateString("en-IN",{ dateStyle:"medium" })}</time>
      </div>
      <div className="flex flex-wrap items-center gap-3"><Stars value={review.rating}/><strong>{review.title}</strong></div>
      <p className="whitespace-pre-wrap">{review.comment}</p>
      <p className="text-sm text-muted">{[review.size && "Size " + review.size, review.fit && fitLabels[review.fit]].filter(Boolean).join(" · ")}</p>
    </div>
    {!!review.images?.length && <Photos key={review.images[0].url} photos={review.images} refresh={refresh}/>}
  </article>;
}

export function Reviews({ productId }: { productId: string }) {
  const { user, status } = useSession();
  const version = useSyncExternalStore(subscribeReviews, () => reviewRevision(productId), () => 0);
  if (status === "loading") return <p role="status">Loading reviews…</p>;
  // Changing the viewer unmounts old cards and cancels their in-flight request.
  const key = JSON.stringify([status, user?.id, productId, version]);
  return <ReviewList key={key} productId={productId}/>;
}

function useReviewPage(path: string, limit: number, filtered = false) {
  const [revision,setRevision] = useState(0);
  const [result,setResult] = useState<{ path:string; data?:ReviewPage; error?:string }>();
  const retryAt = useRef(0);
  const data = result?.path === path ? result.data : undefined;
  const error = result?.path === path ? result.error : undefined;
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
  const cards = error ? <p role="alert">{error} <button className={control} onClick={() => {setResult(undefined);setRevision(v => v+1);}}>Retry</button></p> :
      !data ? <p role="status" className="rounded-xl bg-peach p-5 motion-safe:animate-pulse">Loading reviews…</p> :
      !data.reviews.length ? <p>{filtered ? "No reviews match these filters." : "No reviews yet. Be the first to share your experience."}</p> :
      <div className="flex flex-col [&>article]:grow">{data.reviews.slice(0, limit).map(review => <ReviewCard key={review.id} review={review} refresh={refreshPhoto}/>)}</div>;
  return { data, cards };
}

type Summary = ReviewPage["summary"];

function RatingSummary({ summary, compact = false }: { summary: Summary; compact?: boolean }) {
  if (!summary?.reviewCount || summary.averageRating == null) return null;
  return <aside aria-label="Overall rating" className={`grid items-center grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3 rounded-xl bg-peach p-3 sm:gap-4 sm:p-5 ${compact ? "" : "lg:col-start-2 lg:row-start-1 lg:grid-cols-1 lg:content-center lg:p-6"}`}>
    <div className="text-center text-sm sm:text-base">
      <p className="text-2xl text-olive sm:text-4xl">{Number(summary.averageRating).toFixed(1)} <span className="text-lg">/ 5</span></p>
      <Stars value={summary.averageRating}/>
      <p>{summary.reviewCount} {summary.reviewCount === 1 ? "review" : "reviews"}</p>
    </div>
    <div>{[5,4,3,2,1].map(n => {
      const count = summary.breakdown[n] ?? 0;
      return <div key={n} className="flex items-center gap-2 py-1 text-sm">
        <span>{n} &#9733;</span>
        <div role="meter" aria-label={n+" star reviews"} aria-valuenow={count} aria-valuemin={0} aria-valuemax={summary.reviewCount}
          className="h-2 flex-1 overflow-hidden rounded-full bg-olive/15">
          <div className="h-full rounded-full bg-olive" style={{width: count / summary.reviewCount * 100 + "%"}}/>
        </div>
        <span className="min-w-5 text-right tabular-nums">{count}</span>
      </div>;
    })}</div>
  </aside>;
}

function ReviewList({ productId }: { productId: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const path = "products/" + productId + "/reviews?";
  const { data, cards } = useReviewPage(path + "page=1&limit=2&sort=newest", 2);
  const total = data?.pagination.total ?? 0;
  return <section id="reviews" className="my-8 scroll-mt-28 space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-2xl text-olive">Customer reviews</h2>
      <Link href="/account/orders" className="text-olive underline">Review a delivered purchase</Link>
    </div>
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)] lg:gap-10">
      <RatingSummary summary={data?.summary}/>
      <div className="grid min-w-0 lg:col-start-1 lg:row-start-1">{cards}</div>
    </div>
    {total > 2 && <button type="button" aria-haspopup="dialog" className="min-h-12 w-full rounded-md border border-olive px-6 text-olive hover:bg-olive hover:text-white sm:w-auto"
      onClick={() => { setOpen(true); dialog.current?.showModal(); }}>Show More Reviews ({total})</button>}
    <dialog ref={dialog} aria-label="All customer reviews" onClose={event => { if (event.target === event.currentTarget) setOpen(false); }}
      className="reviews-dialog fixed inset-0 m-auto h-dvh max-h-none w-full max-w-none overflow-hidden bg-cream sm:h-[88dvh] sm:w-[min(92vw,52rem)] sm:rounded-2xl">
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-2 border-b border-olive/20 px-4 py-3 sm:px-6">
          <h2 className="text-xl text-olive">All customer reviews</h2>
          <button type="button" className={control} onClick={() => dialog.current?.close()}>Close</button>
        </div>
        {open && <AllReviews path={path} summary={data?.summary}/>}
      </div>
    </dialog>
  </section>;
}

function AllReviews({ path, summary }: { path: string; summary: Summary }) {
  const [filters,setFilters] = useState({ rating:"", sort:"newest", photos:false, page:1 });
  const { rating,sort,photos,page } = filters;
  const params = new URLSearchParams({ page:String(page),limit:"5",sort });
  if (rating) params.set("rating",rating);
  if (photos) params.set("withPhotos","true");
  const { data, cards } = useReviewPage(path + params, 5, !!rating || photos);
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => { scroll.current?.scrollTo(0, 0); }, [filters]);
  return <div ref={scroll} className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
    <RatingSummary summary={summary} compact/>
    <div className="flex flex-wrap items-center gap-3">
      <select className={control} aria-label="Filter rating" value={rating} onChange={e => setFilters({...filters,page:1,rating:e.target.value})}>
        <option value="">All ratings</option>{[5,4,3,2,1].map(n => <option key={n} value={n}>{n} {n === 1 ? "star" : "stars"}</option>)}
      </select>
      <select className={control} aria-label="Sort reviews" value={sort} onChange={e => setFilters({...filters,page:1,sort:e.target.value})}>
        <option value="newest">Newest first</option><option value="highest">Highest rating</option><option value="lowest">Lowest rating</option>
      </select>
      <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-olive" checked={photos} onChange={e => setFilters({...filters,page:1,photos:e.target.checked})}/>With photos</label>
    </div>
    {cards}
    {data && data.pagination.totalPages > 1 && <div className="flex flex-wrap items-center justify-center gap-3">
      <button className={control} disabled={page <= 1} onClick={() => setFilters({...filters,page:page-1})}>Previous</button>
      <span>{page} / {data.pagination.totalPages} · {data.pagination.total} results</span>
      <button className={control} disabled={page >= data.pagination.totalPages} onClick={() => setFilters({...filters,page:page+1})}>Next</button>
    </div>}
  </div>;
}
