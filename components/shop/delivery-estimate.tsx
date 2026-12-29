export const deliveryWindow = "5–7 business days";

export function DeliveryEstimate() {
  return (
    <p className="mt-3 text-sm text-olive">
      <strong>Estimated delivery</strong> {deliveryWindow}
    </p>
  );
}
