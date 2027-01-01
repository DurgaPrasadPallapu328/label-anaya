import type { BuyNow } from "./buy-now";
import { gatewayOrder, orderUuid, paymentFields, type PaymentRequest, type PaymentResponse } from "./payment-contract";
import { getProductImageUrl } from "@/lib/cart/domain";

type Row = Record<string, unknown>;
const row = (value: unknown): Row => value && typeof value === "object" && !Array.isArray(value) ? value as Row : {};
const text = (value: unknown): string => typeof value === "string" ? value.trim() : "";
const amount = (value: unknown): number | null => Number.isSafeInteger(value) && Number(value) >= 0 ? Number(value) : null;
function entity(value: unknown, key: "preview" | "order") {
  const outer = row(value);
  const data = outer.data ?? outer;
  const nested = row(data)[key];
  return row(nested ?? data);
}

export type DeliveryAddress = { id: string; recipientName: string; phone: string; lines: string[] };
export type OrderItem = { originalPricePaise?: number; discountPercentage?: number; id: string; productId: string; canReview: boolean; hasReviewed: boolean; reviewStatus: string; name: string; sku: string; size: string; quantity: number; imageUrl: string | null; unitPricePaise: number | null; lineTotalPaise: number | null };
export type StatusEntry = { status: string; at: string };
export type Cancellation = { reason: string; cancelledAt: string; actorRole: string };
export type Refund = { status: string; simulated: boolean; amountPaise: number | null; refundedAt: string };
export type Preview = { cartItemIds?: string[]; buyNow?: BuyNow; currency: "INR"; previewId: string; addressId: string; address: DeliveryAddress; items: OrderItem[]; subtotalPaise: number; shippingPaise: number; discountPaise: number; totalPaise: number };
export type Tracking = {
  provider: string; reference: string; trackingUrl: string; courierContactNumber: string;
  estimatedDeliveryDate: string; shippedAt: string; deliveredAt: string;
};

function parseTracking(value: unknown): Tracking | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const data = row(value);
  const url = text(data.trackingUrl);
  const number = text(data.courierContactNumber);
  return {
    provider: text(data.provider), reference: text(data.reference),
    trackingUrl: /^https?:\/\//i.test(url) && URL.canParse(url) ? url : "",
    courierContactNumber: /^\+?\d[\d ()-]*$/.test(number) ? number : "",
    estimatedDeliveryDate: text(data.estimatedDeliveryDate),
    shippedAt: text(data.shippedAt), deliveredAt: text(data.deliveredAt),
  };
}

export type Order = { fulfillmentRevision: number | null; tracking: Tracking | null; id: string; orderNumber: string; createdAt: string; status: string; itemCount: number | null; totalPaise: number | null; subtotalPaise: number | null; shippingPaise: number | null; discountPaise: number | null; paymentStatus: string; paymentMethod: string; paymentSimulated: boolean; address: DeliveryAddress | null; items: OrderItem[]; statusHistory: StatusEntry[]; cancellation: Cancellation | null; refund: Refund | null };
export type OrderPage = { orders: Order[]; page: number; totalPages: number; total: number };

function parseAddress(value: unknown): DeliveryAddress | null {
  const address = row(value);
  const lines = [address.addressLine1 ?? address.line1, address.addressLine2 ?? address.line2, address.landmark, [address.city, address.state, address.postalCode].filter(Boolean).join(", "), address.country].map(text).filter(Boolean);
  if (!lines.length && typeof value === "string") lines.push(value);
  if (!lines.length) return null;
  return { id: text(address.id ?? address.addressId), recipientName: text(address.recipientName ?? address.name), phone: text(address.phone), lines };
}
function parseItems(value: unknown): OrderItem[] {
  if (!Array.isArray(value)) return [];
  return value.map((value, index) => {
    const item = row(value); const product = row(item.product); const quantity = amount(item.quantity);
    return {
      canReview: item.canReview === true && item.hasReviewed !== true && !!text(item.id ?? item.orderItemId),
      hasReviewed: item.hasReviewed === true, reviewStatus: text(item.reviewStatus),
      productId: text(item.productId ?? product.productId ?? product.id), id: text(item.id ?? item.orderItemId ?? item.productId) || String(index), name: text(item.name ?? item.productName ?? product.name) || "Product", sku: text(item.sku ?? product.sku),
      size: text(item.size ?? product.size), quantity: quantity ?? 0,
      imageUrl: getProductImageUrl(text(item.imageUrl ?? product.imageUrl)),
      ...(typeof product.originalPricePaise === "number" && typeof product.discountPercentage === "number"
        ? { originalPricePaise: product.originalPricePaise, discountPercentage: product.discountPercentage } : {}),
      unitPricePaise: amount(item.unitPricePaise ?? item.unitPriceMinor ?? product.unitPriceMinor),
      lineTotalPaise: amount(item.lineTotalPaise ?? item.lineTotalMinor), };
  });
}
export function parsePreview(value: unknown): Preview {
  const preview = entity(value, "preview");
  const address = parseAddress(preview.deliveryAddress ?? preview.shippingAddress ?? preview.address);
  const previewId = text(preview.previewId ?? preview.id);
  const addressId = text(preview.addressId) || address?.id || "";
  const totals = row(preview.totals ?? preview.pricing);
  const subtotalPaise = amount(preview.subtotalPaise ?? totals.subtotalPaise);
  const shippingPaise = amount(preview.shippingPaise ?? preview.shippingChargePaise ?? preview.shippingFeePaise ?? totals.shippingPaise ?? totals.shippingChargePaise);
  const discountPaise = amount(preview.discountPaise ?? preview.discountAmountPaise ?? totals.discountPaise);
  const totalPaise = amount(preview.totalPaise ?? preview.finalTotalPaise ?? preview.grandTotalPaise ?? totals.totalPaise ?? totals.finalTotalPaise);
  const items = parseItems(preview.items);
  if ((preview.currency !== undefined && preview.currency !== "INR") || (address?.id && address.id !== addressId) || !previewId || !addressId || !address || !items.length || subtotalPaise === null || shippingPaise === null || discountPaise === null || totalPaise === null) throw new Error("Unable to read the checkout preview. Please try again.");
  return { currency: "INR", previewId, addressId, address, items, subtotalPaise, shippingPaise, discountPaise, totalPaise };
}
export function parseOrder(value: unknown): Order {
  const order = entity(value, "order");
  const id = text(order.id ?? order.orderId);
  const orderNumber = text(order.orderNumber);
  if (!id || !orderNumber) throw new Error("Unable to read the order confirmation. Please check My Orders.");
  const history = order.fulfillmentEvents ?? order.statusHistory ?? order.history ?? order.timeline;
  const payment = row(order.payment);
  const cancellation = row(order.cancellation);
  const refund = row(order.refund);
  const items = parseItems(order.items);
  return { id, orderNumber, fulfillmentRevision: amount(order.fulfillmentRevision), tracking: parseTracking(order.tracking), createdAt: text(order.createdAt ?? order.placedAt ?? order.orderDate), status: text(order.fulfillmentStatus ?? order.status),
    itemCount: amount(order.itemCount) ?? (items.length ? items.reduce((total, item) => total + item.quantity, 0) : null),
    totalPaise: amount(order.amountPaise ?? order.totalPaise ?? order.finalTotalPaise ?? order.grandTotalPaise ?? row(order.totals).totalPaise),
    subtotalPaise: amount(order.subtotalPaise), shippingPaise: amount(order.shippingPaise), discountPaise: amount(order.discountPaise),
    paymentStatus: text(order.paymentStatus ?? payment.status), paymentMethod: text(order.paymentMethod ?? payment.method), paymentSimulated: payment.simulated === true || ["dummy_online","razorpay_test"].includes(text(order.paymentMethod ?? payment.method)),
    address: parseAddress(order.deliveryAddress ?? order.shippingAddress ?? order.address), items,
    statusHistory: Array.isArray(history) ? history.map(value => ({ status: text(row(value).status), at: text(row(value).createdAt ?? row(value).changedAt ?? row(value).at) })).filter(value => value.status) : [],
    cancellation: text(cancellation.reason) ? { reason: text(cancellation.reason), cancelledAt: text(cancellation.cancelledAt), actorRole: text(cancellation.actorRole) } : null,
    refund: text(refund.status) ? { status: text(refund.status), simulated: refund.simulated === true, amountPaise: amount(refund.amountPaise), refundedAt: text(refund.refundedAt) } : null };
}
export function parseOrders(value: unknown): Order[] {
  const outer = row(value);
  const data = outer.data ?? outer.orders ?? value;
  const list = Array.isArray(data) ? data : row(data).orders;
  if (!Array.isArray(list)) throw new Error("Unable to read your orders. Please try again.");
  return list.map(parseOrder);
}
export function parseOrderPage(value: unknown): OrderPage {
  const outer = row(value);
  const pagination = row(outer.pagination ?? row(outer.data).pagination);
  return { orders: parseOrders(value), page: amount(pagination.page) ?? 1, totalPages: amount(pagination.totalPages) ?? 1, total: amount(pagination.total) ?? 0 };
}

export class CheckoutError extends Error {
  constructor(message: string, public status: number, public code: string, public state = "") { super(message); Object.setPrototypeOf(this, CheckoutError.prototype); }
}
async function send(path: string, method: string, body?: unknown) {
  let response: Response;
  try { response = await fetch(path, { method, credentials: "same-origin", cache: "no-store", referrerPolicy: "no-referrer",
    headers: { "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(95_000) }); }
  catch { throw new CheckoutError("The order service did not respond. Please try again.", 0, "TIMEOUT"); }
  const payload = row(await response.json().catch(() => null));
  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new Event("label-anaya:session-expired"));
    const code = text(payload.code);
    const message = text(payload.error ?? payload.message) || "Unable to complete this request. Please try again.";
    throw new CheckoutError(message, response.status, code, text(payload.state));
  }
  return { payload, status: response.status };
}
async function call(path: string, method: string, body?: unknown) {
  return (await send(path, method, body)).payload;
}

export const checkoutService = {
  preview: async (addressId: string, buyNow?: BuyNow, cartItemIds?: string[]) => {
    const response = await call("/api/checkout/preview", "POST", { addressId, buyNow, cartItemIds });
    const preview = parsePreview(response);
    if (cartItemIds) {
      const returned = new Set(preview.items.map(item => item.id));
      if (preview.items.length !== cartItemIds.length || cartItemIds.some(id => !returned.has(id))) {
        throw new CheckoutError("The preview does not match your selected items.", 409, "CHECKOUT_CHANGED");
      }
      preview.cartItemIds = cartItemIds;
    }
    if (buyNow) {
      const item = preview.items[0];
      const raw = entity(response, "preview").items as unknown[];
      if (preview.items.length !== 1 || item.id !== buyNow.requestId || item.productId !== buyNow.productId ||
          row(row(raw[0]).product).variantId !== buyNow.variantId || item.quantity !== buyNow.quantity) {
        throw new CheckoutError("The preview does not match your selection. Please try again.", 409, "CHECKOUT_CHANGED");
      }
      preview.buyNow = buyNow;
    }
    if (preview.addressId !== addressId) throw new CheckoutError("Select a valid address.", 400, "INVALID_ADDRESS_ID");
    return preview;
  },
  createPayment: async ({ addressId, previewId, buyNow, cartItemIds }: PaymentRequest & Pick<Preview, "buyNow" | "cartItemIds">) => {
    const { status, payload } = await send("/api/payments/razorpay/order", "POST", { addressId, previewId, buyNow, cartItemIds });
    const order = gatewayOrder(payload);
    if (status !== 200 || !order) throw new CheckoutError("Payment service is temporarily unavailable. Please try again later.", 503, "GATEWAY_UNAVAILABLE");
    return order;
  },
  releasePayment: async (orderId: string) => {
    // Best effort on page exit. Server expiry also covers a lost connection.
    await fetch("/api/payments/razorpay/release", {
      method: "POST", credentials: "same-origin", keepalive: true,
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId }),
      signal: AbortSignal.timeout(5000),
    });
  },
  verifyPayment: async (response: PaymentResponse) => {
    const fields = paymentFields(response);
    if (!fields) throw new CheckoutError("Unable to process payment.", 400, "INVALID_PAYMENT");
    const { status, payload } = await send("/api/payments/razorpay/verify", "POST", fields);
    if (status === 202 && payload.state === "awaiting_capture") return null;
    const order = row(payload.order);
    if (status !== 200 || payload.state !== "paid" || !orderUuid.test(text(order.id)) ||
      order.paymentMethod !== "razorpay_test" || text(order.paymentStatus).toLowerCase() !== "paid" ||
      order.currency !== "INR" || !amount(order.totalPaise) || !text(order.orderNumber) || !text(order.fulfillmentStatus))
      throw new CheckoutError("Payment confirmation is unavailable.", 502, "UNCONFIRMED");
    return parseOrder(order);
  },
  cancelOrder: async (id: string, reason: string, revision: number | null) => {
    const data = await call(`/api/orders/${encodeURIComponent(id)}/cancel`, "POST", { reason, expectedRevision: revision ?? undefined });
    const order = parseOrder(data);
    if (order.id !== id || order.status.toLowerCase() !== "cancelled") throw new Error("Refresh the order to check its status.");
    return order;
  },
  listOrders: async (page = 1) => parseOrderPage(await call(`/api/orders?page=${page}&limit=10`, "GET")),
  getTracking: async (id: string) => {
    const order = parseOrder(await call(`/api/orders/${encodeURIComponent(id)}/tracking`, "GET"));
    if (order.id !== id) throw new Error("Unable to confirm tracking for this order.");
    return order;
  },
  getOrder: async (id: string) => parseOrder(await call(`/api/orders/${encodeURIComponent(id)}`, "GET")),
};

