"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSession } from "@/components/auth/session-provider";
import { CartProductImage } from "@/components/cart/cart-product-image";
import { formatCartMoney } from "@/lib/cart/domain";
import { checkoutService, type Order } from "@/lib/checkout/service";
import { OrderReview } from "./review-form";
import { OrderTracking, TrackOrder } from "./order-tracking";
import "./order-history.css";

function date(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(parsed);
}
function Status({ value }: { value: string }) {
  return <span className="order-status">{value.replaceAll("_", " ")}</span>;
}
function Address({ order }: { order: Order }) {
  if (!order.address) return <p className="order-muted">Delivery address is unavailable.</p>;
  return <address className="order-address"><strong>{order.address.recipientName}</strong>{order.address.lines.map((line, index) => <span key={index}>{line}</span>)}{order.address.phone && <span>{order.address.phone}</span>}</address>;
}
function LoadingOrders() {
  return <div className="order-loading" role="status" aria-label="Loading orders"><span /><span /><span /></div>;
}
function CancellationReason({ id, userId }: { id: string; userId: string }) {
  const [reason, setReason] = useState("");
  useEffect(() => {
    let cancelled = false;
    checkoutService.getOrder(id).then(order => { if (!cancelled) setReason(order.cancellation?.reason ?? ""); }).catch(() => {});
    return () => { cancelled = true; };
  }, [id, userId]);
  return reason ? <p className="order-card-cancellation"><strong>Cancellation reason:</strong> {reason}</p> : null;
}

export function OrdersList() {
  const { user, status } = useSession();
  return <OrdersListContent key={user?.id ?? "guest"} userId={user?.id} status={status} />;
}

function OrdersListContent({ userId, status }: { userId?: string; status: "loading" | "authenticated" | "guest" | "error" }) {
  const [result, setResult] = useState<{ owner: string; orders: Order[]; page: number; totalPages: number } | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (status !== "authenticated" || !userId) return;
    let cancelled = false;
    checkoutService.listOrders(page).then(next => {
      if (cancelled) return;
      setResult(previous => {
        const existing = page > 1 && previous?.owner === userId ? previous.orders : [];
        const ids = new Set(existing.map(order => order.id));
        return { owner: userId, orders: [...existing, ...next.orders.filter(order => !ids.has(order.id))], page: next.page, totalPages: next.totalPages };
      });
      setError("");
    }).catch(cause => { if (!cancelled) setError(cause instanceof Error ? cause.message : "Unable to load orders."); });
    return () => { cancelled = true; };
  }, [status, userId, page, reload]);
  const visible = result && result.owner === userId ? result : null;
  if (status !== "authenticated") return <p role="status" className="order-muted">Checking your account...</p>;
  return <section className="orders-page" aria-labelledby="orders-title">
    <header className="orders-heading"><div><p className="orders-eyebrow">Your account</p><h1 id="orders-title">My Orders</h1><p>View your purchases and delivery progress.</p></div><div className="order-heading-actions"><button type="button" className="order-secondary-link" onClick={() => setReload(value => value + 1)}>Refresh orders</button><Link href="/shop" className="order-secondary-link">Continue Shopping</Link></div></header>
    {error && <p role="alert" className="order-error">{error} <button type="button" onClick={() => setReload(value => value + 1)}>Try again</button></p>}
    {!visible && !error && <LoadingOrders />}
    {visible?.orders.length === 0 && <div className="order-empty"><h2>No orders yet</h2><p>Explore the collection and find something you love.</p><Link href="/shop" className="order-primary-link">Continue Shopping</Link></div>}
    {visible && visible.orders.length > 0 && <ul className="order-list">{visible.orders.map(order => <li key={order.id} className="order-card">
      <div className="order-card-heading"><div><p className="order-muted">Order number</p><h2>{order.orderNumber}</h2><p className="order-muted">Placed {date(order.createdAt)}</p></div><Status value={order.status || "Status unavailable"} /></div>
      <dl className="order-card-facts"><div><dt>Items</dt><dd>{order.itemCount ?? "View details"}</dd></div><div><dt>Payment</dt><dd>{order.paymentStatus || "View details"}</dd></div><div><dt>Total</dt><dd>{order.totalPaise !== null ? formatCartMoney(order.totalPaise) : "View details"}</dd></div></dl>
      {order.status.toLowerCase() === "cancelled" && userId && <CancellationReason key={`${order.id}-${reload}`} id={order.id} userId={userId} />}
      <div className="flex flex-wrap items-center gap-4">
      <Link href={`/account/orders/${encodeURIComponent(order.id)}`} className="order-card-link">{order.status.toLowerCase() === "cancelled" ? "View cancellation reason" : order.status === "Delivered" ? "View order & review products" : "View order details"} <span aria-hidden="true">&rarr;</span></Link>
      {order.tracking && order.status !== "Cancelled" ? <TrackOrder order={order} /> :
        ["Processing", "Confirmed", "Packed"].includes(order.status) && <span className="order-muted">Tracking will be available once shipped.</span>}
      </div>
    </li>)}</ul>}
    {visible && visible.page < visible.totalPages && <button type="button" className="order-load-more" disabled={page > visible.page} onClick={() => setPage(value => value + 1)}>{page > visible.page ? "Loading more..." : "Load more orders"}</button>}
  </section>;
}

export function OrderDetail({ id, placed }: { id: string; placed: boolean }) {
  const { user, status } = useSession();
  const userId = user?.id;
  const [result, setResult] = useState<{ owner: string; id: string; order: Order } | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (status !== "authenticated" || !userId) return;
    let cancelled = false;
    checkoutService.getOrder(id).then(order => { if (!cancelled) { setResult({ owner: userId, id, order }); setError(""); } }).catch(cause => { if (!cancelled) setError(cause instanceof Error ? cause.message : "Unable to load order."); });
    return () => { cancelled = true; };
  }, [id, status, userId, reload]);
  const order = result && result.owner === userId && result.id === id ? result.order : null;
  if (status !== "authenticated") return <p role="status" className="order-muted">Checking your account...</p>;
  return <section className="order-detail" aria-labelledby="order-title">
    <div className="order-detail-top">
      <Link href="/account/orders" className="order-back">&larr; Back to My Orders</Link>
      <Link href="/shop" className="order-back">Continue Shopping</Link>
    </div>
    {error && <p role="alert" className="order-error">{error} <button type="button" onClick={() => setReload(value => value + 1)}>Try again</button></p>}
    {!order && !error && <LoadingOrders />}
    {order && <>
      <header className="order-detail-heading"><div><p className="orders-eyebrow">{placed && order.status.toLowerCase() !== "cancelled" ? "Order placed" : "Order details"}</p><h1 id="order-title">{order.orderNumber}</h1><p>Placed {date(order.createdAt)}</p></div><Status value={order.status || "Status unavailable"} /></header>
      {order.status.toLowerCase() === "cancelled" && <section className="order-cancellation" aria-labelledby="order-cancellation-title" role="status"><h2 id="order-cancellation-title">{order.cancellation?.actorRole === "admin" ? "Cancelled by Label Anaya" : "Order cancelled"}</h2><p><strong>Reason:</strong> {order.cancellation?.reason || "The cancellation reason is unavailable. Please contact support for details."}</p>{order.cancellation?.cancelledAt && <p>Cancelled {date(order.cancellation.cancelledAt)}</p>}{order.refund && <p>{order.refund.simulated ? "Simulated refund" : "Refund"}: {order.refund.status}{order.refund.amountPaise !== null && ` - ${formatCartMoney(order.refund.amountPaise)}`}</p>}</section>}
      <div className="order-detail-layout"><div className="order-detail-main">
        <section className="order-panel" aria-labelledby="order-products-title"><div className="order-panel-heading"><h2 id="order-products-title">Products</h2>{order.itemCount !== null && <span>{order.itemCount} {order.itemCount === 1 ? "item" : "items"}</span>}</div>
          {order.items.length ? <ul className="order-products">{order.items.map(item => <li key={item.id} className="order-product"><div className="order-product-image"><CartProductImage imageUrl={item.imageUrl} name={item.name} /></div><div className="order-product-content"><h3>{item.name}</h3>{item.sku && <p className="order-muted">SKU: {item.sku}</p>}<dl className="order-product-facts"><div><dt>Size</dt><dd>{item.size || "One size"}</dd></div><div><dt>Quantity</dt><dd>{item.quantity}</dd></div>{item.unitPricePaise !== null && <div><dt>Unit price</dt><dd>{formatCartMoney(item.unitPricePaise)}</dd></div>}</dl>{item.lineTotalPaise !== null && <p className="order-line-total">Line total <strong>{formatCartMoney(item.lineTotalPaise)}</strong></p>}{order.status.toLowerCase() === "delivered" && item.productId && <OrderReview key={order.id + item.id} item={item} onSubmitted={() => setReload(v => v + 1)}/>}</div></li>)}</ul> : <p className="order-muted">Product details are unavailable for this order.</p>}
        </section>
        {order.status.toLowerCase() !== "cancelled" ? <OrderTracking order={order} /> : (
        <section className="order-panel" aria-labelledby="order-history-title"><h2 id="order-history-title">Status history</h2>{order.statusHistory.length ? <ol className="order-timeline">{order.statusHistory.map((entry, index) => <li key={`${entry.status}-${entry.at}-${index}`}><strong>{entry.status.replaceAll("_", " ")}</strong>{entry.at && <time dateTime={entry.at}>{date(entry.at)}</time>}
            {entry.status.toLowerCase() === "cancelled" && <p className="break-words text-[#6e3028]">
              <strong>Reason:</strong> {order.cancellation?.reason || "Please contact support for the cancellation reason."}
            </p>}
          </li>)}</ol> : <p className="order-muted">Current status: {order.status}</p>}</section>
        )}
      </div><aside className="order-detail-side">
        <section className="order-panel" aria-labelledby="order-total-title"><h2 id="order-total-title">Order summary</h2><dl className="order-totals">{order.subtotalPaise !== null && <div><dt>Subtotal</dt><dd>{formatCartMoney(order.subtotalPaise)}</dd></div>}{order.shippingPaise !== null && <div><dt>Shipping</dt><dd>{order.shippingPaise === 0 ? "Free" : formatCartMoney(order.shippingPaise)}</dd></div>}{order.discountPaise !== null && <div><dt>Discount</dt><dd>{order.discountPaise ? `-${formatCartMoney(order.discountPaise)}` : formatCartMoney(0)}</dd></div>}{order.totalPaise !== null && <div className="order-grand-total"><dt>Total</dt><dd>{formatCartMoney(order.totalPaise)}</dd></div>}</dl></section>
        <section className="order-panel" aria-labelledby="order-address-title"><h2 id="order-address-title">Delivery address</h2><Address order={order} /></section>
        <section className="order-panel" aria-labelledby="order-payment-title"><h2 id="order-payment-title">Payment</h2><p><strong>{order.paymentMethod === "dummy_online" ? "Test Payment" : order.paymentMethod || "Payment method unavailable"}</strong></p>{order.paymentStatus && <p>Status: {order.paymentStatus}</p>}{order.paymentSimulated && <p className="order-payment-note">Simulated payment. No actual payment was collected.</p>}</section>
      </aside></div>
      <nav className="order-detail-actions" aria-label="Order navigation"><button type="button" onClick={() => setReload(value => value + 1)} className="order-secondary-link">Refresh status</button><Link href="/account/orders" className="order-primary-link">View My Orders</Link><Link href="/shop" className="order-secondary-link">Continue Shopping</Link></nav>
    </>}
  </section>;
}
