"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { Customer } from "@/lib/auth/types";
import { cartActions } from "@/lib/cart/store";
import { CheckoutError, checkoutService, type Preview } from "@/lib/checkout/service";
import { orderUuid, previewPattern, refundMessages, type PaymentResponse, type Reversal } from "@/lib/checkout/payment-contract";
import { createCheckout, loadCheckout, verifyWithBackoff } from "@/lib/checkout/razorpay";
import type { PaymentState } from "./payment-result";

const failedMessage = "Payment could not be completed. Please try again or choose another payment method.";
const pendingKey = (owner: string) => "label-anaya:payment-check:" + owner;

// Only a warning flag survives reload. A receipt stays in memory, never in browser storage.
function markPending(owner: string, pending: boolean) {
  try {
    if (pending) sessionStorage.setItem(pendingKey(owner), "1");
    else sessionStorage.removeItem(pendingKey(owner));
  } catch { /* Storage can be disabled. The server still enforces idempotency. */ }
}

export function usePayment(owner: string, issue: (error: CheckoutError) => void, completed: () => void) {
  const [payment, setPayment] = useState<PaymentState>(() => {
    try { if (sessionStorage.getItem(pendingKey(owner))) return { phase: "orders" }; } catch {}
    return { phase: "idle" };
  });
  const [notice, setNotice] = useState("");
  const active = useRef<AbortController | null>(null);
  const popup = useRef<ReturnType<typeof createCheckout> | null>(null);
  const receipt = useRef<{ fields: PaymentResponse; amount: number } | null>(null);
  const verifying = useRef(false);
  const heldOrder = useRef<string | null>(null);
  const release = useRef<Promise<void>>(Promise.resolve());

  function releaseStock() {
    const id = heldOrder.current;
    heldOrder.current = null;
    if (id) release.current = checkoutService.releasePayment(id).catch(() => {});
  }

  useLayoutEffect(() => () => {
    active.current?.abort();
    releaseStock();
    active.current = null;
    popup.current?.close();
    popup.current = null;
    verifying.current = false;
    setNotice("");
    setPayment(receipt.current ? { phase: "pending" } : { phase: "idle" });
  }, []);

  function checkOrders() {
    setPayment({ phase: "orders" });
    void checkoutService.listOrders().catch(() => {});
    void cartActions.fetchCart().catch(() => {});
  }

  async function verify() {
    const saved = receipt.current;
    if (!saved || verifying.current) return;
    const controller = active.current ?? new AbortController();
    active.current = controller;
    verifying.current = true;
    setPayment({ phase: "verifying" });
    try {
      const order = await verifyWithBackoff(saved.fields, controller.signal);
      if (controller.signal.aborted) return;
      if (!order || order.totalPaise !== saved.amount) {
        setPayment({ phase: "pending" });
        return;
      }
      receipt.current = null;
      markPending(owner, false);
      completed();
      setPayment({ phase: "paid", order });
      void cartActions.fetchCart().catch(() => {});
      void checkoutService.listOrders().catch(() => {});
      window.dispatchEvent(new Event("label-anaya:orders-changed"));
    } catch (cause) {
      if (controller.signal.aborted) return;
      if (cause instanceof CheckoutError && cause.code === "PAYMENT_REVERSED" && Object.hasOwn(refundMessages, cause.state)) {
        setPayment({ phase: "reversed", state: cause.state as Reversal });
        if (cause.state === "refunded") {
          receipt.current = null;
          markPending(owner, false);
        }
        void cartActions.fetchCart().catch(() => {});
      } else if (cause instanceof CheckoutError && ["CHECKOUT_NOT_FOUND", "CHECKOUT_COMPLETE"].includes(cause.code)) {
        checkOrders();
      } else {
        setPayment({ phase: "pending", invalid: cause instanceof CheckoutError && cause.code === "INVALID_PAYMENT" });
        if (cause instanceof CheckoutError && cause.code === "EMAIL_NOT_VERIFIED") issue(cause);
        void checkoutService.listOrders().catch(() => {});
      }
    } finally {
      if (!controller.signal.aborted) verifying.current = false;
    }
  }

  async function start(preview: Preview, user: Customer, stillValid: () => boolean) {
    if (active.current || payment.phase !== "idle" || !user.emailVerified || owner !== user.id || !stillValid()) return;
    if (!orderUuid.test(preview.addressId) || !previewPattern.test(preview.previewId) || preview.totalPaise < 100) {
      issue(new CheckoutError("Invalid payment details.", 400, "INVALID_PAYMENT"));
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setNotice("");
    setPayment({ phase: "preparing" });
    try {
      await release.current;
      const Razorpay = await loadCheckout();
      if (controller.signal.aborted) return;
      if (!stillValid()) throw new CheckoutError("Checkout changed.", 409, "CHECKOUT_CHANGED");
      const order = await checkoutService.createPayment(preview);
      if (controller.signal.aborted) {
        void checkoutService.releasePayment(order.orderId).catch(() => {});
        return;
      }
      heldOrder.current = order.orderId;
      const expires = Date.now() + order.reservationSeconds * 1000;
      if (!stillValid()) throw new CheckoutError("Checkout changed.", 409, "CHECKOUT_CHANGED");
      setPayment({ phase: "opening" });
      popup.current = createCheckout(Razorpay, order, preview, user, {
        verify(fields) {
          if (controller.signal.aborted) return;
          popup.current = null;
          heldOrder.current = null;
          markPending(owner, true);
          setNotice("");
          if (!fields) { checkOrders(); return; }
          receipt.current = { fields, amount: order.amount };
          void verify();
        },
        dismiss(failed) {
          if (controller.signal.aborted) return;
          releaseStock();
          active.current = null;
          popup.current = null;
          setPayment({ phase: "idle" });
          setNotice(failed ? failedMessage : Date.now() >= expires ? "Your reservation expired. Select Pay to check availability again." : "Payment window closed. You can continue when ready.");
        },
      });
      popup.current.open();
    } catch (cause) {
      if (controller.signal.aborted || receipt.current) return;
      releaseStock();
      controller.abort();
      active.current = null;
      popup.current = null;
      if (cause instanceof CheckoutError && ["CHECKOUT_NOT_FOUND","CHECKOUT_COMPLETE"].includes(cause.code)) {
        checkOrders();
        return;
      }
      setPayment({ phase: "idle" });
      if (cause instanceof CheckoutError && ["STOCK_RESERVED", "HOLD_EXPIRED"].includes(cause.code)) {
        setNotice(cause.message);
        return;
      }
      issue(cause instanceof CheckoutError ? cause : new CheckoutError("Could not open Razorpay. Please try again.", 0, "OPEN_FAILED"));
    }
  }

  return { payment, notice, start, verify };
}
