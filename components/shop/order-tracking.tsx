"use client";

import { useEffect, useRef, useState } from "react";
import { CheckoutError, checkoutService, type Order } from "@/lib/checkout/service";

const stages = ["Processing", "Confirmed", "Packed", "Shipped", "Out For Delivery", "Delivered"];

function timestamp(value: string) {
  const day = /^\d{4}-\d\d-\d\d$/.test(value);
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return <time dateTime={value}>{new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium", ...(day ? { timeZone: "UTC" } : { timeStyle: "short" }),
  }).format(parsed)}</time>;
}

function Reference({ value }: { value: string }) {
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(timer);
  }, [notice]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setNotice("Tracking number copied successfully.");
    } catch {
      setNotice("Could not copy. Select the tracking number to copy it manually.");
    }
  }
  return <div><dt className="order-muted">Tracking number</dt>
    <dd className="flex items-center gap-1"><strong className="select-all">{value}</strong>
      <button type="button" aria-label="Copy tracking number" title="Copy tracking number" className="grid size-10 shrink-0 place-items-center text-olive" onClick={copy}>
        <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
          <rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h1"/>
        </svg>
      </button>
      {notice && <span role="status" className="fixed bottom-6 left-1/2 z-10 w-max max-w-[90vw] -translate-x-1/2 rounded-lg bg-olive px-4 py-3 text-white shadow-lg">{notice}</span>}
    </dd>
  </div>;
}

export function OrderTracking({ order }: { order: Order }) {
  const t = order.tracking;
  const current = stages.indexOf(order.status);
  const cancelled = order.status.toLowerCase() === "cancelled";
  return <section className="order-panel wrap-anywhere" aria-label="Order tracking">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h2>Track your order</h2><p className="order-muted">{order.orderNumber}</p></div>
      <span className="order-status">{order.status}</span>
    </div>
    {cancelled ? <p className="mt-4">This order was cancelled.</p> : <>
      {t ? <>
        {t.deliveredAt ? <p className="mt-4 text-green-800"><strong>Delivered Successfully</strong> &middot; {timestamp(t.deliveredAt)}</p> :
          t.estimatedDeliveryDate && <p className="mt-4">Estimated delivery <strong>{timestamp(t.estimatedDeliveryDate)}</strong></p>}
        <dl className="my-5 grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr))]">
          {t.provider && <div><dt className="order-muted">Courier</dt><dd><strong>{t.provider}</strong></dd></div>}
          {t.reference && <Reference value={t.reference} />}
          {t.courierContactNumber && <div><dt className="order-muted">Courier contact</dt><dd>{t.courierContactNumber}</dd></div>}
          {t.shippedAt && <div><dt className="order-muted">Shipped on</dt><dd>{timestamp(t.shippedAt)}</dd></div>}
        </dl>
        <div className="flex flex-wrap gap-3">
          {t.trackingUrl && <a className="order-primary-link" target="_blank" rel="noopener noreferrer" href={t.trackingUrl}>Track on Courier Website</a>}
          {t.courierContactNumber && <a className="order-secondary-link" href={`tel:${t.courierContactNumber}`}>Call Courier</a>}
        </div>
      </> : <p className="order-muted mt-4">{current >= 0 && current < 3 ? "Tracking will be available once your order ships." : "Courier details are unavailable for this order."}</p>}
      <h3 className="mt-6 border-t border-olive/20 pt-4 text-lg text-olive">Order progress</h3>
      <ol className="order-timeline">
        {stages.map((stage, index) => {
          const at = order.statusHistory.find(entry => entry.status === stage)?.at ||
            (stage === "Shipped" ? t?.shippedAt : stage === "Delivered" ? t?.deliveredAt : "");
          return <li key={stage} aria-current={index === current ? "step" : undefined}
            className={index > current ? "tracking-upcoming" : ""}>
            <div className="flex flex-wrap items-center gap-2">
              <strong>{stage}</strong>
              {index === current ? <span className="rounded-full bg-olive px-2 text-sm text-white">Current</span> :
                index < current ? <span aria-label="Completed" className="text-olive">&#10003;</span> : <span className="sr-only">Upcoming</span>}
            </div>
            {at && timestamp(at)}
          </li>;
        })}
      </ol>
    </>}
  </section>;
}

function LatestTracking({ order }: { order: Order }) {
  const [latest, setLatest] = useState<Order>();
  const [failure, setFailure] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    checkoutService.getTracking(order.id).then(data => {
      if (!active) return;
      const statusHistory = data.statusHistory.length ? data.statusHistory : order.statusHistory;
      setLatest({ ...data, statusHistory });
      if (!statusHistory.length && data.status !== "Cancelled") {
        // The lightweight tracking response may omit fulfillment events.
        void checkoutService.getOrder(order.id).then(details => {
          if (active && details.id === order.id) setLatest({ ...data, statusHistory: details.statusHistory });
        }).catch(() => { /* Tracking remains usable without optional timestamps. */ });
      }
    }).catch(error => {
      if (!active) return;
      const status = error instanceof CheckoutError ? error.status : 0;
      setFailure(status === 400 ? "Invalid order ID." : status === 404 ? "Order or tracking information not found." :
        status === 401 ? "Please sign in again." : "Unable to load tracking information. Please try again.");
    });
    return () => { active = false; };
  }, [order, attempt]);
  if (failure) return <p role="alert" className="order-error">{failure} <button type="button" onClick={() => { setFailure(""); setAttempt(a => a + 1); }}>Try again</button></p>;
  return latest ? <OrderTracking order={latest} /> :
    <div className="order-loading" role="status" aria-label="Loading tracking information"><span/><span/><span/></div>;
}

export function TrackOrder({ order }: { order: Order }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="order-primary-link" onClick={() => { dialog.current?.showModal(); setOpen(true); }}>Track Order</button>
    <dialog ref={dialog} aria-label="Track your order" onClose={() => setOpen(false)}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[min(38rem,94vw)] rounded-2xl bg-cream p-3 text-inherit shadow-xl backdrop:bg-black/40">
      <div className="sticky top-0 z-10 flex justify-end bg-cream">
        <button type="button" className="order-card-link px-3" onClick={() => dialog.current?.close()}>Close &times;</button>
      </div>
      {open && <LatestTracking order={order} />}
    </dialog>
  </>;
}
