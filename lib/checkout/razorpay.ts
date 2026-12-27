import type { Customer } from "@/lib/auth/types";
import { CheckoutError, checkoutService, type Preview } from "./service";
import { paymentFields, type GatewayOrder, type PaymentResponse } from "./payment-contract";

type Options = {
  key: string; amount: number; currency: "INR"; order_id: string;
  name: string; description: string; image: string;
  theme: { color: string };
  config?: { display: { preferences: { show_default_blocks: boolean } } };
  prefill: { name: string; email: string; contact?: string };
  handler: (response: PaymentResponse) => void;
  timeout: number; retry: { enabled: boolean };
  modal: { ondismiss: () => void };
};
type Checkout = { open(): void; close(): void; on(event: "payment.failed", handler: () => void): void };
type Constructor = new (options: Options) => Checkout;
declare global {
  interface Window { Razorpay?: Constructor }
}

const src = "https://checkout.razorpay.com/v1/checkout.js";
let loading: Promise<Constructor> | undefined;

export function loadCheckout(): Promise<Constructor> {
  if (typeof window === "undefined") return Promise.reject(new Error("Checkout requires a browser."));
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (loading) return loading;
  loading = new Promise<Constructor>((resolve, reject) => {
    const script = document.createElement("script");
    const timer = window.setTimeout(failed, 20000);
    function failed() {
      clearTimeout(timer);
      script.remove();
      reject(new CheckoutError("Unable to load Razorpay. Check your connection and try again.", 0, "SCRIPT_FAILED"));
    }
    script.async = true;
    script.src = src;
    script.onerror = failed;
    script.onload = () => {
      clearTimeout(timer);
      if (window.Razorpay) resolve(window.Razorpay);
      else failed();
    };
    document.head.appendChild(script);
  }).finally(() => { loading = undefined; });
  return loading;
}

export function createCheckout(Razorpay: Constructor, order: GatewayOrder, preview: Preview, user: Customer,
  callbacks: { verify: (response: PaymentResponse | null) => void; dismiss: (failed: boolean) => void }) {
  if (order.amount !== preview.totalPaise || order.currency !== preview.currency)
    throw new CheckoutError("Your total changed. Review the updated amount.", 409, "CHECKOUT_CHANGED");
  let settled = false;

  const checkout = new Razorpay({
    key: order.keyId, amount: order.amount, currency: order.currency, order_id: order.orderId,
    timeout: order.reservationSeconds, retry: { enabled: false },
    name: "Label Anaya", description: "Label Anaya Order Payment",
    image: new URL("/images/Anaya-logo.jpg", window.location.origin).href,
    theme: { color: "#4B5320" },
    ...(window.matchMedia?.("(max-width: 767px)").matches && {
      config: { display: { preferences: { show_default_blocks: true } } },
    }),
    prefill: {
      name: [user.firstName, user.lastName].filter(Boolean).join(" "),
      email: user.email, contact: preview.address.phone || user.phone || undefined,
    },
    handler(response) {
      if (settled) return;
      settled = true;
      callbacks.verify(response?.razorpay_order_id === order.orderId ? paymentFields(response) : null);
    },
    modal: { ondismiss() {
      if (settled) return;
      settled = true;
      callbacks.dismiss(false);
    } },
  });
  checkout.on("payment.failed", () => {
    if (settled) return;
    settled = true;
    callbacks.dismiss(true);
    checkout.close();
  });
  return checkout;
}

// Retry the receipt, never the payment. A timeout can mean a successful capture.
export async function verifyWithBackoff(receipt: PaymentResponse, signal: AbortSignal, delays = [1500, 3000, 6000]) {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    try {
      const order = await checkoutService.verifyPayment(receipt);
      if (order) return order;
    } catch (error) {
      if (!(error instanceof CheckoutError) || (error.status > 0 && error.status < 500)) throw error;
    }
    if (attempt >= delays.length) return null;
    await new Promise<void>(resolve => {
      const timer = setTimeout(resolve, delays[attempt]);
      signal.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
    });
  }
}

export function checkoutIssue(code: string) {
  switch (code) {
    case "INVALID_ADDRESS_ID": case "ADDRESS_NOT_FOUND": return "address";
    case "CHECKOUT_CHANGED": case "INVALID_PREVIEW": return "preview";
    case "CHECKOUT_NOT_FOUND": case "CHECKOUT_COMPLETE": return "orders";
    case "EMPTY_CART": case "ITEM_UNAVAILABLE": case "INSUFFICIENT_STOCK": case "MULTIPLE_ITEM_ERRORS": return "cart";
    case "EMAIL_NOT_VERIFIED": return "email";
    default: return "error";
  }
}
