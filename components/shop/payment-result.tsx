import Link from "next/link";
import { inr, refundMessages, type Reversal } from "@/lib/checkout/payment-contract";
import type { Order } from "@/lib/checkout/service";

export type PaymentState =
  | { phase: "idle" | "preparing" | "opening" | "verifying" | "orders" }
  | { phase: "pending"; invalid?: boolean }
  | { phase: "paid"; order: Order }
  | { phase: "reversed"; state: Reversal };

const primary = "inline-flex min-h-12 items-center justify-center rounded-md bg-olive px-6 text-white";
const secondary = "inline-flex min-h-12 items-center justify-center rounded-md border border-olive/40 px-6 text-olive";

export function PaymentResult({ payment, retry }: { payment: PaymentState; retry?: () => void }) {
  const processing = payment.phase === "verifying";
  const success = payment.phase === "paid";
  return <section aria-live="polite" className="mx-auto my-8 max-w-xl rounded-2xl border border-olive/15 bg-peach p-6 text-center shadow-sm sm:p-10">
    <p className="text-sm tracking-widest text-olive uppercase">Razorpay · Test Mode</p>
    {success ? <>
      <span aria-hidden="true" className="mx-auto my-5 grid size-16 place-items-center rounded-full bg-olive text-3xl text-white">✓</span>
      <h1 className="text-3xl text-olive">Payment Successful</h1>
      <p className="mt-3">Thank you for shopping with Label Anaya! Your order has been placed successfully.</p>
      <p className="mt-1 text-sm text-muted">Test payment only. No real money was collected.</p>
      <dl className="my-6 space-y-3 rounded-xl bg-cream p-5 text-left">
        {[["Order ID",payment.order.orderNumber],["Amount paid",inr(payment.order.totalPaise!)],
          ["Payment status",payment.order.paymentStatus],["Order status",payment.order.status.replaceAll("_"," ")]].map(([label,value]) =>
          <div key={label} className="flex flex-wrap justify-between gap-2"><dt>{label}</dt><dd className="font-semibold capitalize">{value}</dd></div>)}
      </dl>
      <div className="flex flex-wrap justify-center gap-3">
        <Link replace className={primary} href={"/account/orders/" + payment.order.id}>View Order Details</Link>
        <Link replace className={secondary} href="/shop">Continue Shopping</Link>
      </div>
    </> : processing ? <>
      <div aria-hidden="true" className="mx-auto my-6 size-10 rounded-full border-4 border-olive/20 border-t-olive motion-safe:animate-spin"/>
      <h1 className="text-2xl text-olive">Verifying Payment…</h1>
      <p className="mt-3">Your payment is being verified. Please wait a moment.</p>
    </> : <>
      <h1 className="my-4 text-2xl text-olive">{payment.phase === "reversed" ? "Refund status" : payment.phase === "orders" ? "Check your orders" : "Payment verification pending"}</h1>
      {payment.phase === "pending" && payment.invalid && <p role="alert">Unable to process payment. Please try again.</p>}
      <p>{payment.phase === "reversed" ? refundMessages[payment.state] :
        payment.phase === "orders" ? "This checkout is no longer available. Check My Orders before making another payment." :
        "We haven’t confirmed your payment yet. Please check My Orders and avoid paying again. Contact support if the order does not appear."}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {retry && <button type="button" className={primary} onClick={retry}>Check Payment Status</button>}
        <Link className={secondary} href="/account/orders">View My Orders</Link>
      </div>
    </>}
  </section>;
}
