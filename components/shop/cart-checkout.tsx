"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "@/components/auth/session-provider";
import { listAddresses } from "@/lib/auth/client";
import type { Address } from "@/lib/auth/types";
import { cartActions, useCart } from "@/lib/cart/store";
import { formatCartMoney, getCartQuantityLimit } from "@/lib/cart/domain";
import { checkoutService, CheckoutError, type Preview } from "@/lib/checkout/service";
import { CartProductImage } from "@/components/cart/cart-product-image";

function addressText(address: Preview["address"]) {
  return <address className="not-italic"><strong>{address.recipientName}</strong>{address.lines.map((line, index) => <span key={index} className="block">{line}</span>)}{address.phone && <span className="block">{address.phone}</span>}</address>;
}

export function CartCheckout() {
  const router = useRouter();
  const { user, status } = useSession();
  const userId = user?.id;
  const cart = useCart();
  const [addresses, setAddresses] = useState<Address[] | null>(null);
  const [addressOwner, setAddressOwner] = useState("");
  const [addressId, setAddressId] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewSignature, setPreviewSignature] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uncertainRequest, setUncertainRequest] = useState<{ addressId: string; previewId: string; paymentMethod: "dummy_online" } | null>(null);
  const lock = useRef(false);
  const generation = useRef(0);
  const requestedPreviewKey = useRef("");
  const cartSignature = useMemo(() => JSON.stringify([cart.accountId, cart.items.map(item => [item.id, item.quantity, item.needsAttention]), cart.subtotalPaise]), [cart.accountId, cart.items, cart.subtotalPaise]);
  const validCart = cart.hydrated && cart.items.length > 0 && !cart.items.some(item => item.needsAttention || item.quantity > getCartQuantityLimit(item.product));
  const previewKey = `${addressId}|${cartSignature}`;

  useEffect(() => {
    if (status === "guest") router.replace("/login?returnTo=%2Fcheckout");
    else if (status === "authenticated" && !user?.emailVerified) router.replace("/account");
  }, [status, user?.emailVerified, router]);
  useEffect(() => {
    if (status !== "authenticated" || !user?.emailVerified) return;
    let cancelled = false;
    void Promise.all([listAddresses(), cartActions.fetchCart()]).then(([result]) => {
      if (cancelled) return;
      setAddresses(result.addresses);
      setAddressOwner(userId!);
      setAddressId(result.addresses.find(address => address.isDefault)?.id || result.addresses[0]?.id || "");
    }).catch(cause => { if (!cancelled) setError(cause instanceof Error ? cause.message : "Unable to load checkout. Please try again."); });
    return () => { cancelled = true; };
  }, [status, userId, user?.emailVerified]);
  useEffect(() => {
    generation.current++;
  }, [addressId, cartSignature]);

  async function loadPreview() {
    if (!addressId || !validCart || lock.current) return;
    requestedPreviewKey.current = previewKey;
    const version = ++generation.current;
    setBusy(true); setError(""); setPreview(null); setUncertainRequest(null);
    try {
      const result = await checkoutService.preview(addressId);
      if (generation.current === version) { setPreview(result); setPreviewSignature(cartSignature); }
    } catch (cause) {
      if (generation.current === version) { setError(cause instanceof Error ? cause.message : "Unable to preview checkout."); if (cause instanceof CheckoutError && cause.status === 409) void cartActions.fetchCart().catch(() => {}); }
    } finally { if (generation.current === version) setBusy(false); }
  }
  useEffect(() => {
    if (!addressId || !validCart || addressOwner !== userId || !addresses?.length) return;
    if (preview && previewSignature === cartSignature && preview.addressId === addressId) return;
    if (requestedPreviewKey.current === previewKey) return;
    void loadPreview();
    // Preview loading is keyed by address and cart contents; loadPreview reads the latest values from this render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addressId, validCart, addressOwner, userId, addresses, preview, previewSignature, cartSignature, previewKey]);
  async function submitOrder(request: { addressId: string; previewId: string; paymentMethod: "dummy_online" }) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const order = await checkoutService.placeOrder(request);
      setUncertainRequest(null);
      void cartActions.fetchCart().catch(() => {});
      router.replace(`/account/orders/${encodeURIComponent(order.id)}?placed=1`);
    } catch (cause) {
      if (cause instanceof CheckoutError && cause.uncertain) {
        setUncertainRequest(request);
        setError("We could not confirm whether your order was placed. Check My Orders, or retry with the same request.");
      } else if (cause instanceof CheckoutError && cause.code === "ONLINE_PAYMENT_UNAVAILABLE") { setError(cause.message); } else if (cause instanceof CheckoutError && cause.status === 409) {
        setPreview(null); setPreviewSignature(""); setUncertainRequest(null); requestedPreviewKey.current = "";
        setError(cause.message + " Your bag was updated. Review the refreshed checkout details.");
        void cartActions.fetchCart().catch(() => {});
      } else setError(cause instanceof Error ? cause.message : "Unable to place your order. Please try again.");
    } finally { lock.current = false; setBusy(false); }
  }
  if (status === "loading" || status === "error" || status !== "authenticated" || !user?.emailVerified) return <p role="status">Checking your account…</p>;
  if (cart.accountId !== user.id) return <p role="status">Checking your bag…</p>;
  const visibleAddresses = addressOwner === user.id ? addresses : null;
  const currentPreview = preview && previewSignature === cartSignature && preview.addressId === addressId ? preview : null;
  return <section className="mx-auto max-w-4xl"><h1 className="mb-6 text-3xl text-olive">Checkout</h1>
    {error && <p role="alert" className="mb-5 rounded-lg bg-peach p-4 text-red-800">{error}</p>}
    <section className="mb-6 rounded-xl bg-peach p-5"><h2 className="mb-3 text-xl text-olive">Delivery address</h2>
      {visibleAddresses === null ? <p role="status">Loading addresses…</p> : visibleAddresses.length === 0 ? <p>Add a delivery address to continue. <Link href="/account/addresses/new" className="underline">Add address</Link></p> : <><label htmlFor="checkout-address" className="mb-2 block">Choose an address</label><select id="checkout-address" value={addressId} onChange={event => setAddressId(event.target.value)} disabled={busy} className="w-full rounded-md border border-olive/40 bg-cream p-3">{visibleAddresses.map(address => <option key={address.id} value={address.id}>{address.recipientName} — {address.addressLine1}, {address.city}{address.isDefault ? " (Default)" : ""}</option>)}</select><Link href="/account/addresses" className="mt-3 inline-block underline">Manage addresses</Link></>}
    </section>
    {!cart.hydrated || cart.pending ? <p role="status">Checking your bag…</p> : !cart.items.length ? <p>Your cart is empty. <Link href="/shop" className="underline">Continue Shopping</Link></p> : !validCart ? <p role="alert">Your cart has unavailable items or insufficient stock. <Link href="/cart" className="underline">Review cart</Link>.</p> : <>
      {!currentPreview && !error && !!visibleAddresses?.length && <p role="status">Preparing your order preview…</p>}
      {!currentPreview && error && !!visibleAddresses?.length && <button type="button" disabled={!addressId || busy} onClick={() => { requestedPreviewKey.current = ""; void loadPreview(); }} className="min-h-12 rounded-md bg-olive px-6 text-white disabled:opacity-50">{busy ? "Preparing preview…" : "Try again"}</button>}
      {currentPreview && <><section className="rounded-xl bg-peach p-5"><h2 className="mb-3 text-xl text-olive">Order preview</h2><h3 className="font-semibold">Deliver to</h3>{addressText(currentPreview.address)}<ul className="my-5 space-y-4">{currentPreview.items.map(item => <li key={item.id} className="flex gap-4 border-t border-olive/20 pt-4"><div className="w-24 shrink-0"><CartProductImage imageUrl={item.imageUrl} name={item.name} /></div><div><strong>{item.name}</strong>{item.size && <p>Size: {item.size}</p>}<p>Quantity: {item.quantity}</p>{item.unitPricePaise !== null && <p>Unit price: {formatCartMoney(item.unitPricePaise)}</p>}{item.lineTotalPaise !== null && <p>Line total: {formatCartMoney(item.lineTotalPaise)}</p>}</div></li>)}</ul><dl className="space-y-2 border-t border-olive/20 pt-4"><div className="flex justify-between"><dt>Subtotal</dt><dd>{formatCartMoney(currentPreview.subtotalPaise)}</dd></div><div className="flex justify-between"><dt>Shipping</dt><dd>{formatCartMoney(currentPreview.shippingPaise)}</dd></div><div className="flex justify-between"><dt>Discount</dt><dd>-{formatCartMoney(currentPreview.discountPaise)}</dd></div><div className="flex justify-between text-xl font-semibold"><dt>Final total</dt><dd>{formatCartMoney(currentPreview.totalPaise)}</dd></div></dl></section><section className="my-6 rounded-xl bg-cream p-5"><h2 className="text-xl text-olive">Test Payment</h2><p>No actual payment will be collected.</p><button type="button" disabled={busy || !validCart || !!uncertainRequest} onClick={() => void submitOrder({ addressId: currentPreview.addressId, previewId: currentPreview.previewId, paymentMethod: "dummy_online" })} className="mt-4 min-h-12 rounded-md bg-olive px-6 text-white disabled:opacity-50">{busy ? "Placing order…" : "Place Order"}</button></section></>}
      {uncertainRequest && <div className="space-x-4"><button type="button" disabled={busy} onClick={() => void submitOrder(uncertainRequest)} className="min-h-12 rounded-md bg-olive px-6 text-white disabled:opacity-50">Retry same order request</button><Link href="/account/orders" className="underline">Check My Orders</Link></div>}
    </>}
  </section>;
}

