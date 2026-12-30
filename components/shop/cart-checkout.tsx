"use client";

import { DiscountLabel } from "@/components/shop/discount-label";
import { VerificationReminder } from "@/components/auth/verification-reminder";
import { DeliveryEstimate } from "./delivery-estimate";
import Link from "next/link";
import { bagPath, checkoutPath } from "@/lib/checkout/buy-now";
import type { CartLine } from "@/lib/cart/domain";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSession } from "@/components/auth/session-provider";
import { listAddresses } from "@/lib/auth/client";
import type { Address } from "@/lib/auth/types";
import { cartActions, useCart } from "@/lib/cart/store";
import { formatCartMoney, getCartQuantityLimit, getCartSubtotal } from "@/lib/cart/domain";
import { checkoutService, CheckoutError, type Preview } from "@/lib/checkout/service";
import { preferredCheckoutAddress, rememberCheckoutAddress } from "@/lib/checkout/address";
import { CartProductImage } from "@/components/cart/cart-product-image";
import { CartDrawerButton } from "@/components/cart/cart-bag-link";
import { inr, orderUuid, previewPattern } from "@/lib/checkout/payment-contract";
import { checkoutIssue } from "@/lib/checkout/razorpay";
import { PaymentResult } from "./payment-result";
import { usePayment } from "./use-payment";
import { BrandLoader } from "@/components/ui/brand-loader";

const typeLabel = { home: "Home", work: "Work", other: "Other" };


function SavedAddress({ address }: { address: Address }) {
  return <>
    {address.isDefault && <span className="mb-1 block text-sm text-olive">Default</span>}
    <strong className="block">{typeLabel[address.addressType]} &middot; {address.recipientName}</strong>
    <span className="block">{address.phone}</span>
    <span className="block">{address.addressLine1}</span>
    {address.addressLine2 && <span className="block">{address.addressLine2}</span>}
    {address.landmark && <span className="block">{address.landmark}</span>}
    <span className="block">{address.city}, {address.state} {address.postalCode}</span>
  </>;
}

type CheckoutProps = { direct?: CartLine; cartItemIds?: string[] };

export function CartCheckout({ direct, cartItemIds }: CheckoutProps) {
  const { user } = useSession();
  return <Checkout key={JSON.stringify([user?.id, direct, cartItemIds])} direct={direct} cartItemIds={cartItemIds} />;
}

function Checkout({ direct, cartItemIds }: CheckoutProps) {
  const router = useRouter();
  const picker = useRef<HTMLDialogElement>(null);
  const { user, status } = useSession();
  const userId = user?.id;
  const bag = useCart();
  const buyNow = direct && {
    requestId: direct.id, productId: direct.product.productId,
    variantId: direct.product.variantId ?? null, quantity: direct.quantity,
  };
  const checkoutReturn = encodeURIComponent(buyNow ? checkoutPath(buyNow) : bagPath(cartItemIds));
  const cart = useMemo(() => {
    if (cartItemIds) {
      const items = bag.items.filter(item => cartItemIds.includes(item.id));
      return { ...bag, items, subtotalPaise: getCartSubtotal(items) };
    }
    return direct ? {
      accountId: userId, hydrated: true, pending: false, error: "", items: [direct],
      subtotalPaise: direct.product.unitPriceMinor * direct.quantity,
    } : bag;
  }, [direct, userId, bag, cartItemIds]);
  const [addresses, setAddresses] = useState<Address[] | null>(null);
  const [addressOwner, setAddressOwner] = useState("");
  const [addressId, setAddressId] = useState("");
  const [justVerified, setJustVerified] = useState(false);
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewSignature, setPreviewSignature] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [addressRefresh, setAddressRefresh] = useState(0);
  const [previewRevision, setPreviewRevision] = useState(0);
  const [reviewNotice, setReviewNotice] = useState("");
  const payable = useRef<Preview | null>(null);
  const { payment, notice, start, verify } = usePayment(userId ?? "", handleIssue, () => {
    setPreview(null);
    setPreviewSignature("");
    window.scrollTo(0, 0);
  });
  const paying = payment.phase !== "idle";
  const generation = useRef(0);
  const cartSignature = useMemo(() => JSON.stringify([cart.accountId, cart.items.map(item => [item.id, item.quantity, item.needsAttention]), cart.subtotalPaise]), [cart.accountId, cart.items, cart.subtotalPaise]);
  const missingSelection = cartItemIds && cart.items.length !== cartItemIds.length;
  const validCart = !missingSelection && cart.hydrated && cart.items.length > 0 && !cart.items.some(item => item.needsAttention || item.quantity > getCartQuantityLimit(item.product));

  useEffect(() => {
    if (status === "guest") router.replace("/login?returnTo=" + checkoutReturn);
  }, [status, router, checkoutReturn]);
  useEffect(() => {
    if (status !== "authenticated" || !userId) return;
    let cancelled = false;
    void Promise.all([listAddresses(), direct ? undefined : cartActions.fetchCart()]).then(([result]) => {
      if (cancelled) return;
      setAddresses(result.addresses);
      setAddressOwner(userId!);
      const nextId = addressRefresh ? "" : preferredCheckoutAddress(result.addresses);
      setAddressId(nextId);
      rememberCheckoutAddress(nextId);
    }).catch(cause => { if (!cancelled) setError(cause instanceof Error ? cause.message : "Unable to load checkout. Please try again."); });
    return () => { cancelled = true; };
  }, [status, userId, addressRefresh, direct]);
  useLayoutEffect(() => {
    generation.current++;
  }, [addressId, cartSignature]);
  // Discard totals when the cached checkout page is hidden.
  useLayoutEffect(() => {
    return () => {
      setPreview(null);
      setPreviewSignature("");
      setAddresses(null);
      setAddressOwner("");
      setBusy(false);
      setError("");
      generation.current = -1;
      setReviewNotice("");
    };
  }, []);

  function chooseAddress(id: string) {
    setError("");
    setAddressId(id);
    rememberCheckoutAddress(id);
    setPreview(null);
    setPreviewSignature("");
    setReviewNotice("");
  }

  async function loadPreview() {
    if (!addressId || !validCart || paying) return;
    const version = ++generation.current;
    setBusy(true); setError(""); setPreview(null);
    try {
      const result = await checkoutService.preview(addressId, buyNow, cartItemIds);
      if (generation.current === version) { setPreview(result); setPreviewSignature(cartSignature); }
    } catch (cause) {
      if (generation.current !== version) return;
      if (cause instanceof CheckoutError) handleIssue(cause, true);
      else setError("Unable to preview checkout. Please try again.");
    } finally { if (version === generation.current) setBusy(false); }
  }

  function handleIssue(cause: CheckoutError, fromPreview = false) {
    switch (checkoutIssue(cause.code)) {
      case "email":
        setJustVerified(false);
        setVerificationRequired(true);
        break;
      case "address":
        setPreview(null);
        setAddressId("");
        setAddresses(null);
        setAddressRefresh(v => v + 1);
        setError("Please select a valid delivery address.");
        break;
      case "preview":
        setPreview(null);
        setReviewNotice("Your checkout changed. Please review the updated items and total before paying.");
        if (!fromPreview) {
          setBusy(true);
          void (direct ? Promise.resolve() : cartActions.fetchCart()).then(() => setPreviewRevision(v => v + 1)).catch(() => {
            setBusy(false);
            setError("Unable to refresh your bag. Please review your cart.");
          });
        }
        break;
      case "cart":
        setPreview(null);
        setError(cause.message);
        if (!direct) void cartActions.fetchCart().catch(() => {});
        break;
      default:
        setError(cause.code === "GATEWAY_UNAVAILABLE" ? "Payment service is temporarily unavailable. Please try again later." :
          cause.code === "INVALID_PAYMENT" ? "Unable to process payment. Please try again." : cause.message);
    }
  }

  const currentPreview = preview && previewSignature === cartSignature && preview.addressId === addressId ? preview : null;
  const visibleAddresses = addressOwner === userId ? addresses : null;
  const selected = visibleAddresses?.find(address => address.id === addressId);
  const needsVerification = (!user?.emailVerified && !justVerified) || verificationRequired;
  const canPay = !!currentPreview && !!selected && !needsVerification && !busy && !cart.pending && !cart.error &&
    validCart && currentPreview.totalPaise >= 100 && orderUuid.test(addressId) && previewPattern.test(currentPreview.previewId);

  useLayoutEffect(() => {
    payable.current = canPay ? currentPreview : null;
    return () => { payable.current = null; };
  }, [canPay, currentPreview]);

  const reloadPreview = useEffectEvent(loadPreview);
  useEffect(() => {
    if (!selected || !validCart || needsVerification) return;
    const timer = setTimeout(() => {
      void reloadPreview();
    }, 0);
    return () => clearTimeout(timer);
  }, [selected, validCart, needsVerification, cartSignature, previewRevision]);

  if (status === "error") return <p role="alert">Unable to check your account. Please try again.</p>;
  if (status === "loading" || status !== "authenticated" || !user) return <BrandLoader />;
  if (cart.accountId !== user.id || !cart.hydrated) return <BrandLoader />;
  if (payment.phase !== "idle" && payment.phase !== "preparing" && payment.phase !== "opening") {
    return <>
      {verificationRequired && <VerificationReminder required onVerified={() => { setVerificationRequired(false); void verify(); }} />}
      <PaymentResult payment={payment} retry={payment.phase === "pending" || (payment.phase === "reversed" && payment.state === "refund_pending") ? verify : undefined}/>
    </>;
  }
  // The preview API can require verification. Only its response can authorize submission.
  const review = currentPreview ?? {
    items: cart.items.map(({ id, product, quantity }) => ({
      id, name: product.name, size: product.size, imageUrl: product.imageUrl ?? null, quantity,
      originalPricePaise: product.originalPricePaise, discountPercentage: product.discountPercentage,
      unitPricePaise: product.unitPriceMinor, lineTotalPaise: product.unitPriceMinor * quantity,
    })),
    subtotalPaise: cart.subtotalPaise,
  };

  const addHref = `/account/addresses/new?returnTo=${checkoutReturn}`;
  const loadingCheckout = !error && cart.pending && !cart.items.length;

  return <section className="mx-auto min-w-0 max-w-6xl wrap-anywhere">
    {!direct && cart.items.map(item => item.adjustedFrom && getCartQuantityLimit(item.product) > 0 ?
      <p key={item.id} role="status" className="mb-4 rounded-lg bg-peach p-4">
        {item.product.name} {item.product.size} - Quantity updated from {item.adjustedFrom} to {item.quantity} due to limited stock. Please review the total before paying.
      </p> : null)}
    {reviewNotice && <p role="status" className="mb-4 rounded-lg bg-peach p-4">{reviewNotice}</p>}
    {error && <p role="alert" className="mb-5 rounded-lg bg-peach p-4 text-red-800">{error}</p>}
    {loadingCheckout ? <BrandLoader /> : missingSelection ? <p role="alert">Your selection changed. <CartDrawerButton className="underline">Review cart</CartDrawerButton></p> : !cart.items.length ? <p>Your cart is empty. <Link href="/shop" className="underline">Continue Shopping</Link></p> : !validCart ? <p role="alert">Your cart has unavailable items or insufficient stock. <CartDrawerButton className="underline">Review cart</CartDrawerButton>.</p> : (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,23rem)] lg:gap-7">
      <div className="grid min-w-0 grid-cols-1 gap-4">
        <button type="button" disabled={paying} aria-haspopup="dialog" onClick={() => picker.current?.showModal()}
          className="flex w-full min-w-0 items-center gap-3 rounded-xl border border-olive/25 bg-peach px-4 py-3 text-left md:hidden">
          <svg className="size-5 shrink-0 text-olive" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>
          </svg>
          <span className="min-w-0 flex-1">
            <strong className="block truncate">{selected ? selected.recipientName + " - " + selected.postalCode : "Delivery addresses"}</strong>
            <span className="block truncate text-sm text-muted">{selected ? [selected.addressLine1, selected.city, selected.state].join(", ") : "Choose or add a delivery address"}</span>
          </span>
          <span className="shrink-0 font-semibold text-olive underline underline-offset-4">{selected ? "Change" : "Choose"}</span>
        </button>
        <dialog ref={picker} aria-labelledby="delivery-addresses-title" className="fixed inset-0 mx-auto mt-auto mb-0 max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-cream text-left text-inherit shadow-xl open:flex sm:my-auto sm:rounded-2xl">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-olive/15 px-4 py-3 sm:px-6">
            <h2 id="delivery-addresses-title" className="text-xl text-olive">Delivery addresses</h2>
            <button type="button" aria-label="Close addresses" className="-mr-2 size-11 shrink-0 rounded-full text-2xl text-olive hover:bg-peach" onClick={() => picker.current?.close()}>&times;</button>
          </div>
          <div className="overflow-y-auto overscroll-contain p-4 sm:p-6">
            {visibleAddresses === null ? error ?
              <button type="button" className="underline" onClick={() => { setError(""); setAddressRefresh(v => v + 1); }}>Retry loading addresses</button>
              : <p role="status">Loading delivery addresses...</p> : !visibleAddresses.length ? <p className="text-muted">Add a delivery address to continue.</p> : <fieldset className="min-w-0">
              <legend className="sr-only">Choose a delivery address</legend>
              <ul className="grid gap-3">
                {visibleAddresses.map(address => (
                  <li key={address.id} className="flex min-w-0 items-start justify-between gap-3 rounded-lg border border-olive/20 p-4 has-checked:border-olive has-checked:bg-peach">
                    <label className="flex min-w-0 flex-1 cursor-pointer gap-3">
                      <input type="radio" disabled={paying} name="checkout-address" value={address.id} checked={addressId === address.id} onChange={() => { chooseAddress(address.id); picker.current?.close(); }} className="mt-1 size-4 shrink-0 accent-olive" />
                      <span className="min-w-0 [overflow-wrap:anywhere]"><SavedAddress address={address} /></span>
                    </label>
                    <Link href={`/account/addresses/${address.id}?returnTo=${checkoutReturn}`} aria-label={"Edit address for " + address.recipientName} onClick={() => picker.current?.close()} className="inline-flex min-h-11 shrink-0 items-center rounded-md border border-olive/40 px-3 text-sm text-olive">Edit</Link>
                  </li>
                ))}
              </ul>
            </fieldset>}
          </div>
          <div className="shrink-0 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">
            <Link href={addHref} onClick={() => picker.current?.close()} className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-olive px-4 font-semibold text-white hover:bg-olive/90">
              <span aria-hidden="true" className="text-xl font-normal">+</span>
              Add new address
            </Link>
          </div>
        </dialog>
        <section className="rounded-xl border border-olive/15 bg-cream p-4 sm:p-5">
          <h2 className="mb-4 text-xl text-olive">Order preview</h2>
          <ul className="divide-y divide-olive/15">
            {review.items.map(item => (
              <li key={item.id} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                <div className="w-16 shrink-0 sm:w-24">
                  <CartProductImage imageUrl={item.imageUrl} name={item.name} />
                </div>
                <div className="min-w-0 flex-1">
                  <strong className="text-lg">{item.name}</strong>
                  <p className="mt-1 text-muted">{item.size && <>Size: {item.size} &middot; </>}Quantity: {item.quantity}</p>
                  <DiscountLabel original={item.originalPricePaise} percentage={item.discountPercentage} unit={item.unitPricePaise} quantity={item.quantity} />
                  {item.quantity > 1 && item.unitPricePaise !== null && <p className="text-sm text-muted">{formatCartMoney(item.unitPricePaise)} each</p>}
                  {item.lineTotalPaise !== null && <p className="mt-2 font-semibold text-olive">{formatCartMoney(item.lineTotalPaise)}</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="checkout-address-title" className="hidden rounded-xl border border-olive/15 bg-cream p-5 md:block">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="checkout-address-title" className="text-xl text-olive">Delivery address</h2>
            <button type="button" disabled={paying} aria-haspopup="dialog" aria-label={selected ? "Change delivery address" : "Choose delivery address"} onClick={() => picker.current?.showModal()}
              className="min-h-11 shrink-0 font-semibold text-olive underline underline-offset-4">{selected ? "Change" : "Choose"}</button>
          </div>
          {selected ? <div className="space-y-1"><SavedAddress address={selected} /></div> : <p className="text-muted">Choose or add a delivery address</p>}
        </section>
      </div>
      <aside aria-label="Order summary" className="min-w-0 rounded-xl bg-peach p-4 sm:p-5">
        <h2 className="text-xl text-olive">Order summary</h2>
        <DeliveryEstimate />
        <dl className="mt-5 space-y-2 border-t border-olive/20 pt-4"><div className="flex justify-between"><dt>Subtotal</dt><dd>{formatCartMoney(review.subtotalPaise)}</dd></div>{currentPreview ? <><div className="flex justify-between"><dt>Shipping</dt><dd>{formatCartMoney(currentPreview.shippingPaise)}</dd></div><div className="flex justify-between"><dt>Discount</dt><dd>-{formatCartMoney(currentPreview.discountPaise)}</dd></div><div className="flex justify-between text-xl font-semibold"><dt>Final total</dt><dd>{inr(currentPreview.totalPaise)}</dd></div></> : <div><dt className="sr-only">Final total</dt><dd>{!selected ? "Select a delivery address to confirm your total." : needsVerification ? "Shipping, discounts and final total will be confirmed after email verification." : error || reviewNotice ? "Total not confirmed." : "Confirming final total..."}</dd></div>}</dl>
        {!currentPreview && selected && !needsVerification && !busy && !paying && (error || reviewNotice) &&
          <button type="button" onClick={() => void loadPreview()} className="mt-3 min-h-11 underline">Retry order preview</button>}
      {needsVerification ? <VerificationReminder key={user.id} checkout={!verificationRequired} required={verificationRequired} onVerified={() => {
        setVerificationRequired(false);
        setJustVerified(true);
      }} /> : justVerified && <p role="status" className="mt-6 rounded-xl bg-peach p-4 sm:p-5 text-green-800">Your email has been verified. You can proceed to checkout.</p>}
      <section className="mt-5 border-t border-olive/20 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl text-olive">Payment</h2>
          <span className="rounded-full bg-peach px-3 py-1 text-sm text-olive">Razorpay &middot; Test Mode</span>
        </div>
        <p className="mt-2 text-sm text-muted">When you select Pay, we hold your items for up to 5 minutes. Closing the payment window releases the hold.</p>
        <p className="mt-2 text-sm text-muted">Test payments only. No real money will be collected.</p>
        {notice && <p role="status" className="mt-3">{notice}</p>}
        {cart.error && <p role="alert">{cart.error}</p>}
        <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row">
          <button type="button" disabled={!canPay || paying} onClick={() => {
            if (!currentPreview || !canPay) return;
            setError("");
            setReviewNotice("");
            void start(currentPreview, user, () => payable.current === currentPreview);
          }} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-md bg-olive px-6 text-white disabled:opacity-50">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="4" y="10" width="16" height="12" rx="2"/><path d="M7 10V7a5 5 0 0 1 10 0v3M12 15v3"/></svg>
            {payment.phase === "preparing" ? "Preparing Payment..." : payment.phase === "opening" ? "Opening Razorpay..." :
              busy ? "Confirming total..." : currentPreview ? "Pay " + inr(currentPreview.totalPaise) : "Pay Now"}
          </button>
        </div>
        <p className="mt-3 text-center text-sm text-muted">Secure payments powered by Razorpay</p>
      </section>
      </aside>
    </div>)}
  </section>;
}
