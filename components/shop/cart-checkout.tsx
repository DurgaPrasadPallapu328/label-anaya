"use client";

import { VerificationReminder } from "@/components/auth/verification-reminder";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSession } from "@/components/auth/session-provider";
import { listAddresses } from "@/lib/auth/client";
import type { Address } from "@/lib/auth/types";
import { cartActions, useCart } from "@/lib/cart/store";
import { formatCartMoney, getCartQuantityLimit } from "@/lib/cart/domain";
import { checkoutService, CheckoutError, type Preview } from "@/lib/checkout/service";
import { preferredCheckoutAddress, rememberCheckoutAddress } from "@/lib/checkout/address";
import { CartProductImage } from "@/components/cart/cart-product-image";
import { BrandLoader } from "@/components/ui/brand-loader";

const typeLabel = { home: "Home", work: "Work", other: "Other" };
const checkoutReturn = encodeURIComponent("/checkout");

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

export function CartCheckout() {
  const router = useRouter();
  const { user, status } = useSession();
  const userId = user?.id;
  const cart = useCart();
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
  const [uncertainRequest, setUncertainRequest] = useState<{ addressId: string; previewId: string; paymentMethod: "dummy_online" } | null>(null);
  const lock = useRef(false);
  const generation = useRef(0);
  const cartSignature = useMemo(() => JSON.stringify([cart.accountId, cart.items.map(item => [item.id, item.quantity, item.needsAttention]), cart.subtotalPaise]), [cart.accountId, cart.items, cart.subtotalPaise]);
  const validCart = cart.hydrated && cart.items.length > 0 && !cart.items.some(item => item.needsAttention || item.quantity > getCartQuantityLimit(item.product));

  useEffect(() => {
    if (status === "guest") router.replace("/login?returnTo=%2Fcheckout");
  }, [status, router]);
  useEffect(() => {
    if (status !== "authenticated" || !userId) return;
    let cancelled = false;
    void Promise.all([listAddresses(), cartActions.fetchCart()]).then(([result]) => {
      if (cancelled) return;
      setAddresses(result.addresses);
      setAddressOwner(userId!);
      const nextId = preferredCheckoutAddress(result.addresses);
      setAddressId(nextId);
      rememberCheckoutAddress(nextId);
    }).catch(cause => { if (!cancelled) setError(cause instanceof Error ? cause.message : "Unable to load checkout. Please try again."); });
    return () => { cancelled = true; };
  }, [status, userId]);
  useEffect(() => {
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
      setUncertainRequest(null);
    };
  }, []);

  function chooseAddress(id: string) {
    setAddressId(id);
    rememberCheckoutAddress(id);
    setPreview(null);
    setPreviewSignature("");
    setUncertainRequest(null);
  }

  async function loadPreview() {
    if (!addressId || !validCart || lock.current) return;
    const version = ++generation.current;
    setBusy(true); setError(""); setPreview(null); setUncertainRequest(null);
    try {
      const result = await checkoutService.preview(addressId);
      if (generation.current === version) { setPreview(result); setPreviewSignature(cartSignature); }
    } catch (cause) {
      if (generation.current !== version) return;
      if (cause instanceof CheckoutError && (cause.code === "EMAIL_NOT_VERIFIED" ||
        /verify your email before placing an order/i.test(cause.message))) {
        setVerificationRequired(true);
        setJustVerified(false);
        return;
      }
      setError(cause instanceof Error ? cause.message : "Unable to preview checkout.");
      if (cause instanceof CheckoutError && cause.status === 409) void cartActions.fetchCart().catch(() => {});
    } finally { if (generation.current === version) setBusy(false); }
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

  async function submitOrder(request: { addressId: string; previewId: string; paymentMethod: "dummy_online" }) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const order = await checkoutService.placeOrder(request);
      setUncertainRequest(null);
      void cartActions.fetchCart().catch(() => {});
      router.replace(`/account/orders/${encodeURIComponent(order.id)}?placed=1`);
    } catch (cause) {
      if (cause instanceof CheckoutError && cause.status === 403 && cause.code === "EMAIL_NOT_VERIFIED") {
        setJustVerified(false);
        setVerificationRequired(true);
      } else if (cause instanceof CheckoutError && cause.uncertain) {
        setUncertainRequest(request);
        setError("We could not confirm whether your order was placed. Check My Orders, or retry with the same request.");
      } else if (cause instanceof CheckoutError && cause.code === "ONLINE_PAYMENT_UNAVAILABLE") { setError(cause.message); } else if (cause instanceof CheckoutError && cause.status === 409) {
        setPreview(null); setPreviewSignature(""); setUncertainRequest(null);
        setError(cause.message + " Your bag was updated. Review the refreshed checkout details.");
        void cartActions.fetchCart().catch(() => {});
      } else setError(cause instanceof Error ? cause.message : "Unable to place your order. Please try again.");
    } finally { lock.current = false; setBusy(false); }
  }

  if (status === "error") return <p role="alert">Unable to check your account. Please try again.</p>;
  if (status === "loading" || status !== "authenticated" || !user) return <BrandLoader />;
  if (cart.accountId !== user.id || !cart.hydrated) return <BrandLoader />;
  const visibleAddresses = addressOwner === user.id ? addresses : null;
  const currentPreview = preview && previewSignature === cartSignature && preview.addressId === addressId ? preview : null;
  const selected = visibleAddresses?.find(address => address.id === addressId);
  // The preview API can require verification. Only its response can authorize submission.
  const review = currentPreview ?? {
    items: cart.items.map(({ id, product, quantity }) => ({
      id, name: product.name, size: product.size, imageUrl: product.imageUrl ?? null, quantity,
      unitPricePaise: product.unitPriceMinor, lineTotalPaise: product.unitPriceMinor * quantity,
    })),
    subtotalPaise: cart.subtotalPaise,
  };
  const needsVerification = !user.emailVerified || verificationRequired;
  const addHref = `/account/addresses/new?returnTo=${checkoutReturn}`;
  const loadingCheckout = !error && (visibleAddresses === null || cart.pending && !cart.items.length);

  return <section className="mx-auto max-w-4xl"><h1 className="mb-6 text-3xl text-olive">Checkout</h1>
    {error && <p role="alert" className="mb-5 rounded-lg bg-peach p-4 text-red-800">{error}</p>}
    {loadingCheckout ? <BrandLoader /> : !cart.items.length ? <p>Your cart is empty. <Link href="/shop" className="underline">Continue Shopping</Link></p> : !validCart ? <p role="alert">Your cart has unavailable items or insufficient stock. <Link href="/cart" className="underline">Review cart</Link>.</p> : step === "address" ? <>
      <section className="mb-6 rounded-xl bg-peach p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl text-olive">Delivery addresses</h2>
          <Link href={addHref} className="inline-flex min-h-11 items-center rounded-md bg-olive px-4 text-white">Add new address</Link>
        </div>
        {!visibleAddresses?.length ? <p>Add a delivery address to continue.</p> : <fieldset>
          <legend className="sr-only">Choose a delivery address</legend>
          <ul className="space-y-4">{visibleAddresses.map(address => <li key={address.id} className="rounded-xl border border-olive/20 bg-cream p-4">
            <div className="flex items-start justify-between gap-3">
              <label className="flex min-w-0 flex-1 cursor-pointer gap-3">
                <input type="radio" name="checkout-address" value={address.id} checked={addressId === address.id} onChange={() => chooseAddress(address.id)} className="mt-1 size-4 accent-olive" />
                <span className="min-w-0"><SavedAddress address={address} /></span>
              </label>
              <Link href={`/account/addresses/${address.id}?returnTo=${checkoutReturn}`} className="inline-flex min-h-9 shrink-0 items-center rounded-md border border-olive/40 px-3 text-sm text-olive">Edit</Link>
            </div>
          </li>)}</ul>
        </fieldset>}
      </section>
      <button type="button" disabled={!addressId || !visibleAddresses?.length || busy} onClick={goToPreview} className="min-h-12 rounded-md bg-olive px-6 text-white disabled:opacity-50">Next</button>
    </> : <>
      {!currentPreview && !needsVerification && !busy && <button type="button" disabled={!addressId || busy} onClick={() => void loadPreview()} className="mb-5 min-h-12 rounded-md bg-olive px-6 text-white disabled:opacity-50">{busy ? "Preparing preview…" : "Try again"}</button>}
      <section className="rounded-xl bg-peach p-5"><h2 className="mb-3 text-xl text-olive">Order preview</h2><ul className="space-y-4">{review.items.map(item => <li key={item.id} className="flex gap-4 border-t border-olive/20 pt-4 first:border-t-0 first:pt-0"><div className="w-24 shrink-0"><CartProductImage imageUrl={item.imageUrl} name={item.name} /></div><div><strong>{item.name}</strong>{item.size && <p>Size: {item.size}</p>}<p>Quantity: {item.quantity}</p>{item.unitPricePaise !== null && <p>Unit price: {formatCartMoney(item.unitPricePaise)}</p>}{item.lineTotalPaise !== null && <p>Line total: {formatCartMoney(item.lineTotalPaise)}</p>}</div></li>)}</ul><dl className="mt-5 space-y-2 border-t border-olive/20 pt-4"><div className="flex justify-between"><dt>Subtotal</dt><dd>{formatCartMoney(review.subtotalPaise)}</dd></div>{currentPreview ? <><div className="flex justify-between"><dt>Shipping</dt><dd>{formatCartMoney(currentPreview.shippingPaise)}</dd></div><div className="flex justify-between"><dt>Discount</dt><dd>-{formatCartMoney(currentPreview.discountPaise)}</dd></div><div className="flex justify-between text-xl font-semibold"><dt>Final total</dt><dd>{formatCartMoney(currentPreview.totalPaise)}</dd></div></> : <div><dt className="sr-only">Final total</dt><dd>{needsVerification ? "Shipping, discounts and final total will be confirmed after email verification." : busy ? "Confirming final total..." : "Refresh the preview to confirm your total."}</dd></div>}</dl></section>
      <section className="mt-6 rounded-xl bg-peach p-5"><h2 className="mb-3 text-xl text-olive">Deliver to</h2>{currentPreview ? addressText(currentPreview.address) : selected && <SavedAddress address={selected} />}</section>
      {needsVerification ? <VerificationReminder key={user.id} checkout required={verificationRequired} onVerified={() => {
        setVerificationRequired(false);
        setJustVerified(true);
        void loadPreview();
      }} /> : justVerified && <p role="status" className="mt-6 rounded-xl bg-peach p-5 text-green-800">Your email has been verified. You can proceed to checkout.</p>}
      <section className="my-6 rounded-xl bg-cream p-5"><h2 className="text-xl text-olive">Test Payment</h2><p>No actual payment will be collected.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" disabled={busy} onClick={goBack} className="min-h-12 rounded-md border border-olive/40 px-6 text-olive disabled:opacity-50">Back</button>
          <button type="button" disabled={!currentPreview || busy || !validCart || !!uncertainRequest || !user.emailVerified || verificationRequired} onClick={() => currentPreview && void submitOrder({ addressId: currentPreview.addressId, previewId: currentPreview.previewId, paymentMethod: "dummy_online" })} className="min-h-12 rounded-md bg-olive px-6 text-white disabled:opacity-50">{busy && currentPreview ? "Placing order…" : "Place Order"}</button>
        </div>
      </section>
      {uncertainRequest && <div className="space-x-4"><button type="button" disabled={busy || !user.emailVerified || verificationRequired} onClick={() => void submitOrder(uncertainRequest)} className="min-h-12 rounded-md bg-olive px-6 text-white disabled:opacity-50">Retry same order request</button><Link href="/account/orders" className="underline">Check My Orders</Link></div>}
    </>}
  </section>;
}
