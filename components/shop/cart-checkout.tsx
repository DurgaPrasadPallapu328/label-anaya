"use client";

import { VerificationReminder } from "@/components/auth/verification-reminder";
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


function addressText(address: Preview["address"]) {
  return <address className="not-italic"><strong>{address.recipientName}</strong>{address.lines.map((line, index) => <span key={index} className="block">{line}</span>)}{address.phone && <span className="block">{address.phone}</span>}</address>;
}

function SavedAddress({ address }: { address: Address }) {
  return <>
    {address.isDefault && <p className="mb-1 text-sm text-olive">Default</p>}
    <p><strong>{typeLabel[address.addressType]} · {address.recipientName}</strong></p>
    <p>{address.phone}</p>
    <p>{address.addressLine1}</p>
    {address.addressLine2 && <p>{address.addressLine2}</p>}
    {address.landmark && <p>{address.landmark}</p>}
    <p>{address.city}, {address.state} {address.postalCode}</p>
  </>;
}

type CheckoutProps = { direct?: CartLine; cartItemIds?: string[] };

export function CartCheckout({ direct, cartItemIds }: CheckoutProps) {
  const { user } = useSession();
  return <Checkout key={JSON.stringify([user?.id, direct, cartItemIds])} direct={direct} cartItemIds={cartItemIds} />;
}

function Checkout({ direct, cartItemIds }: CheckoutProps) {
  const router = useRouter();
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
  const [step, setStep] = useState<"address" | "preview">("address");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewSignature, setPreviewSignature] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [addressRefresh, setAddressRefresh] = useState(0);
  const [refreshPreview, setRefreshPreview] = useState(false);
  const [reviewNotice, setReviewNotice] = useState("");
  const payable = useRef<Preview | null>(null);
  const { payment, notice, start, verify } = usePayment(userId ?? "", handleIssue, () => {
    setPreview(null);
    setPreviewSignature("");
    setStep("address");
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
      const nextId = preferredCheckoutAddress(result.addresses);
      setAddressId(nextId);
      rememberCheckoutAddress(nextId);
    }).catch(cause => { if (!cancelled) setError(cause instanceof Error ? cause.message : "Unable to load checkout. Please try again."); });
    return () => { cancelled = true; };
  }, [status, userId, addressRefresh, direct]);
  useLayoutEffect(() => {
    generation.current++;
  }, [addressId, cartSignature]);
  // Cache Components keeps this page mounted while hidden. Reset the wizard so
  // the next Checkout visit starts on the address list instead of a stale preview.
  useLayoutEffect(() => {
    return () => {
      setStep("address");
      setPreview(null);
      setPreviewSignature("");
      setAddresses(null);
      setAddressOwner("");
      setBusy(false);
      setError("");
      generation.current = -1;
      setRefreshPreview(false);
      setReviewNotice("");
    };
  }, []);

  function chooseAddress(id: string) {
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
    } finally { setBusy(false); }
  }

  function goToPreview() {
    if (!addressId || !validCart) return;
    rememberCheckoutAddress(addressId);
    setStep("preview");
    setError("");
    setJustVerified(false);
    if (user?.emailVerified) void loadPreview();
  }

  function goBack() {
    setStep("address");
    setPreview(null);
    setPreviewSignature("");
    setError("");
  }

  function handleIssue(cause: CheckoutError, fromPreview = false) {
    switch (checkoutIssue(cause.code)) {
      case "email":
        setJustVerified(false);
        setVerificationRequired(true);
        break;
      case "address":
        goBack();
        setAddresses(null);
        setAddressRefresh(v => v + 1);
        setError("Please select a valid delivery address.");
        break;
      case "preview":
        setPreview(null);
        setReviewNotice("Your checkout changed. Please review the updated items and total before paying.");
        if (!fromPreview) {
          setBusy(true);
          void (direct ? Promise.resolve() : cartActions.fetchCart()).then(() => setRefreshPreview(true)).catch(() => {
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
  const needsVerification = !user?.emailVerified || verificationRequired;
  const canPay = !!currentPreview && !!selected && !needsVerification && !busy && !cart.pending && !cart.error &&
    validCart && currentPreview.totalPaise >= 100 && orderUuid.test(addressId) && previewPattern.test(currentPreview.previewId);

  useLayoutEffect(() => {
    payable.current = canPay ? currentPreview : null;
    return () => { payable.current = null; };
  }, [canPay, currentPreview]);

  const reloadPreview = useEffectEvent(loadPreview);
  useEffect(() => {
    if (!refreshPreview || cart.pending) return;
    const timer = setTimeout(() => {
      setRefreshPreview(false);
      setBusy(false);
      if (validCart && addressId && step === "preview") void reloadPreview();
    }, 0);
    return () => clearTimeout(timer);
  }, [refreshPreview, cart.pending, validCart, addressId, step]);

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
      unitPricePaise: product.unitPriceMinor, lineTotalPaise: product.unitPriceMinor * quantity,
    })),
    subtotalPaise: cart.subtotalPaise,
  };

  const addHref = `/account/addresses/new?returnTo=${checkoutReturn}`;
  const loadingCheckout = !error && (visibleAddresses === null || cart.pending && !cart.items.length);

  return <section className="mx-auto min-w-0 max-w-4xl wrap-anywhere"><h1 className="mb-6 text-3xl text-olive">Checkout</h1>
    {!direct && cart.items.map(item => item.adjustedFrom && getCartQuantityLimit(item.product) > 0 ?
      <p key={item.id} role="status" className="mb-4 rounded-lg bg-peach p-4">
        {item.product.name} {item.product.size} - Quantity updated from {item.adjustedFrom} to {item.quantity} due to limited stock. Please review the total before paying.
      </p> : null)}
    {reviewNotice && <p role="status" className="mb-4 rounded-lg bg-peach p-4">{reviewNotice}</p>}
    {error && <p role="alert" className="mb-5 rounded-lg bg-peach p-4 text-red-800">{error}</p>}
    {loadingCheckout ? <BrandLoader /> : missingSelection ? <p role="alert">Your selection changed. <CartDrawerButton className="underline">Review cart</CartDrawerButton></p> : !cart.items.length ? <p>Your cart is empty. <Link href="/shop" className="underline">Continue Shopping</Link></p> : !validCart ? <p role="alert">Your cart has unavailable items or insufficient stock. <CartDrawerButton className="underline">Review cart</CartDrawerButton>.</p> : step === "address" ? <>
      <section className="mb-6 rounded-xl bg-peach p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl text-olive">Delivery addresses</h2>
          <Link href={addHref} className="inline-flex min-h-11 items-center rounded-md bg-olive px-4 text-white">Add new address</Link>
        </div>
        {!visibleAddresses?.length ? <p>Add a delivery address to continue.</p> : <fieldset>
          <legend className="sr-only">Choose a delivery address</legend>
          <ul className="space-y-4">{visibleAddresses.map(address => <li key={address.id} className="rounded-xl border border-olive/20 bg-cream p-4">
            <div className="flex flex-wrap items-start justify-between gap-3 sm:flex-nowrap">
              <label className="flex min-w-0 flex-1 basis-48 cursor-pointer sm:basis-0 gap-3">
                <input type="radio" name="checkout-address" value={address.id} checked={addressId === address.id} onChange={() => chooseAddress(address.id)} className="mt-1 size-4 accent-olive" />
                <span className="min-w-0"><SavedAddress address={address} /></span>
              </label>
              <Link href={`/account/addresses/${address.id}?returnTo=${checkoutReturn}`} className="inline-flex min-h-9 shrink-0 items-center rounded-md border border-olive/40 px-3 text-sm text-olive">Edit</Link>
            </div>
          </li>)}</ul>
        </fieldset>}
      </section>
      <button type="button" disabled={!addressId || !visibleAddresses?.length || busy || paying || cart.pending} onClick={goToPreview} className="min-h-12 rounded-md bg-olive px-6 text-white disabled:opacity-50">Next</button>
    </> : <>
      {!currentPreview && !needsVerification && !busy && !paying && <button type="button" disabled={!addressId || busy} onClick={() => void loadPreview()} className="mb-5 min-h-12 rounded-md bg-olive px-6 text-white disabled:opacity-50">{busy ? "Preparing preview…" : "Try again"}</button>}
      <section className="rounded-xl bg-peach p-4 sm:p-5"><h2 className="mb-3 text-xl text-olive">Order preview</h2><ul className="space-y-4">{review.items.map(item => <li key={item.id} className="flex gap-3 sm:gap-4 border-t border-olive/20 pt-4 first:border-t-0 first:pt-0"><div className="w-16 shrink-0 sm:w-24"><CartProductImage imageUrl={item.imageUrl} name={item.name} /></div><div className="min-w-0"><strong>{item.name}</strong>{item.size && <p>Size: {item.size}</p>}<p>Quantity: {item.quantity}</p>{item.unitPricePaise !== null && <p>Unit price: {formatCartMoney(item.unitPricePaise)}</p>}{item.lineTotalPaise !== null && <p>Line total: {formatCartMoney(item.lineTotalPaise)}</p>}</div></li>)}</ul><dl className="mt-5 space-y-2 border-t border-olive/20 pt-4"><div className="flex justify-between"><dt>Subtotal</dt><dd>{formatCartMoney(review.subtotalPaise)}</dd></div>{currentPreview ? <><div className="flex justify-between"><dt>Shipping</dt><dd>{formatCartMoney(currentPreview.shippingPaise)}</dd></div><div className="flex justify-between"><dt>Discount</dt><dd>-{formatCartMoney(currentPreview.discountPaise)}</dd></div><div className="flex justify-between text-xl font-semibold"><dt>Final total</dt><dd>{inr(currentPreview.totalPaise)}</dd></div></> : <div><dt className="sr-only">Final total</dt><dd>{needsVerification ? "Shipping, discounts and final total will be confirmed after email verification." : busy ? "Confirming final total..." : "Refresh the preview to confirm your total."}</dd></div>}</dl></section>
      <section className="mt-6 rounded-xl bg-peach p-4 sm:p-5"><h2 className="mb-3 text-xl text-olive">Deliver to</h2>{currentPreview ? addressText(currentPreview.address) : selected && <SavedAddress address={selected} />}</section>
      {needsVerification ? <VerificationReminder key={user.id} checkout={!verificationRequired} required={verificationRequired} onVerified={() => {
        setVerificationRequired(false);
        setJustVerified(true);
        void loadPreview();
      }} /> : justVerified && <p role="status" className="mt-6 rounded-xl bg-peach p-4 sm:p-5 text-green-800">Your email has been verified. You can proceed to checkout.</p>}
      <section className="my-6 rounded-xl border border-olive/15 bg-cream p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl text-olive">Payment</h2>
          <span className="rounded-full bg-peach px-3 py-1 text-sm text-olive">Razorpay &middot; Test Mode</span>
        </div>
        <p className="mt-2 text-sm text-muted">When you select Pay, we hold your items for up to 5 minutes. Closing the payment window releases the hold.</p>
        <p className="mt-2 text-sm text-muted">Test payments only. No real money will be collected.</p>
        {notice && <p role="status" className="mt-3">{notice}</p>}
        {cart.error && <p role="alert">{cart.error}</p>}
        <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row">
          <button type="button" disabled={busy || paying} onClick={goBack} className="min-h-12 rounded-md border border-olive/40 px-6 text-olive disabled:opacity-50">Back</button>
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
    </>}
  </section>;
}
