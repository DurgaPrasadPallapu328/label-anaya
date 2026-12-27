export const orderUuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const previewPattern = /^[a-f0-9]{64}$/;
export type PaymentRequest = { addressId: string; previewId: string };
export type GatewayOrder = { keyId: string; orderId: string; amount: number; currency: "INR"; mode: "test"; reservationSeconds: number };
export type PaymentResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };

export function paymentFields(input: Partial<PaymentResponse>): PaymentResponse | null {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = input;
  if (typeof razorpay_order_id !== "string" || !/^order_[A-Za-z0-9]+$/.test(razorpay_order_id) ||
    typeof razorpay_payment_id !== "string" || !/^pay_[A-Za-z0-9]+$/.test(razorpay_payment_id) ||
    typeof razorpay_signature !== "string" || !/^[a-f0-9]{64}$/i.test(razorpay_signature)) return null;
  return { razorpay_order_id, razorpay_payment_id, razorpay_signature };
}

export function gatewayOrder(input: unknown): GatewayOrder | null {
  if (!input || typeof input !== "object") return null;
  const { keyId, orderId, amount, currency, mode, reservationSeconds } = input as Record<string, unknown>;
  if (mode !== "test" || currency !== "INR" || typeof keyId !== "string" || !/^rzp_test_[A-Za-z0-9]+$/.test(keyId) ||
    typeof orderId !== "string" || !/^order_[A-Za-z0-9]+$/.test(orderId) ||
    typeof reservationSeconds !== "number" || !Number.isInteger(reservationSeconds) || reservationSeconds < 1 || reservationSeconds > 300 ||
    typeof amount !== "number" || !Number.isSafeInteger(amount) || amount < 100) return null;
  return { keyId, orderId, amount, currency, mode, reservationSeconds };
}

export const refundMessages = {
  refund_pending: "Your payment was received, but your order could not be completed. A refund is being processed.",
  refunded: "Your order could not be completed. Your payment has been refunded.",
  refund_failed: "We could not complete your order or confirm your refund. Please contact customer support.",
};
export type Reversal = keyof typeof refundMessages;

export function inr(paise: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(paise / 100);
}
