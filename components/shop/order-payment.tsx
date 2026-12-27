"use client";

import { useRef, useState, type FormEvent } from "react";
import { checkoutService, type Order } from "@/lib/checkout/service";
import { cartActions } from "@/lib/cart/store";
import { inr } from "@/lib/checkout/payment-contract";

export function methodLabel(order: Order) {
  if (order.paymentMethod === "razorpay_test") return "Razorpay · Test Payment";
  if (order.paymentMethod === "dummy_online") return "Test Payment";
  return order.paymentMethod || "Payment method unavailable";
}

export function OrderPayment({ order, refresh }: { order: Order; refresh: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const lock = useRef(false);
  const refund = order.refund;
  const cancellable = ["processing","confirmed","packed"].includes(order.status.toLowerCase()) &&
    order.paymentStatus.toLowerCase() === "paid" && ["razorpay_test","dummy_online"].includes(order.paymentMethod);
  async function cancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason") ?? "").trim();
    if (!reason || reason.length > 500) { setError("Please enter a reason of 1 to 500 characters."); return; }
    if (lock.current || !cancellable) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await checkoutService.cancelOrder(order.id, reason, order.fulfillmentRevision);
      cartActions.refreshStock();
      dialog.current?.close();
      window.dispatchEvent(new Event("label-anaya:orders-changed"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to confirm cancellation. Check the order status.");
    } finally {
      refresh();
      lock.current = false;
      setBusy(false);
    }
  }

  return <section className="order-panel" aria-labelledby="order-payment-title">
    <h2 id="order-payment-title">Payment</h2>
    <p>Payment method: <strong>{methodLabel(order)}</strong></p>
    {order.paymentStatus && <p>Payment status: {order.paymentStatus}</p>}
    {order.totalPaise !== null && ["paid","refunded","partially_refunded"].includes(order.paymentStatus.toLowerCase()) &&
      <p>Amount paid: {inr(order.totalPaise)}</p>}
    {order.paymentSimulated && <p className="order-payment-note">Test Mode. No real money was collected.</p>}
    {refund && <div className="mt-4 border-t border-olive/20 pt-3" role="status">
      <p>Refund status: <strong>{refund.status.toLowerCase() === "pending" ? "Processing" : refund.status}</strong></p>
      {refund.amountPaise !== null && <p>Refund amount: {inr(refund.amountPaise)}</p>}
      {refund.refundedAt && <p>Refunded on {new Date(refund.refundedAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}</p>}
      {refund.status.toLowerCase() === "failed" && <p>Please contact customer support about this refund.</p>}
      <button className="order-card-link" onClick={refresh}>Refresh refund status</button>
    </div>}
    {cancellable && <>
      <button type="button" className="order-card-link mt-3" onClick={() => { setError(""); dialog.current?.showModal(); }}>Cancel order</button>
      <dialog ref={dialog} aria-label="Cancel order" onCancel={event => { if (busy) event.preventDefault(); }}
        className="fixed inset-0 m-auto w-[min(94vw,30rem)] rounded-xl bg-cream p-6 text-inherit backdrop:bg-black/40">
        <form className="space-y-4" onSubmit={cancel}>
          <h2>Cancel {order.orderNumber}?</h2>
          <p>This cancels the entire order. You can check the test refund status here afterwards.</p>
          <label className="block">Reason for cancellation
            <textarea className="mt-2 block w-full rounded-md border border-olive/30 bg-white p-3" required maxLength={500} rows={3} name="reason" disabled={busy}/>
          </label>
          {error && <p role="alert" className="text-red-800">{error}</p>}
          <div className="flex flex-wrap gap-3">
            <button className="order-secondary-link" type="button" disabled={busy} onClick={() => dialog.current?.close()}>Keep order</button>
            <button className="order-primary-link" disabled={busy}>{busy ? "Cancelling…" : "Confirm cancellation"}</button>
          </div>
        </form>
      </dialog>
    </>}
  </section>;
}
