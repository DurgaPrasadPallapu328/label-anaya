export type Review = {
  isMine?: boolean;
  id: string; productId: string; productName?: string; customerName: string; orderId?: string;
  title: string | null; comment: string; rating: number; createdAt: string; verifiedPurchase: boolean;
  fit: string | null; size: string | null; images: { id: string; url: string }[];
  status?: "pending" | "approved" | "rejected" | "hidden"; rejectionReason?: string | null;
};
export type ReviewPage = {
  reviews: Review[];
  summary?: { averageRating: number | null; reviewCount: number; breakdown: Record<string,number> };
  pagination: { total: number; totalPages: number; page: number };
};

export class ReviewError extends Error {
  constructor(message: string, public code: string) { super(message); }
}

export async function reviewsApi<T>(path: string, body?: FormData | Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const response = await fetch("/api/" + path, {
    method: body ? "POST" : "GET", credentials: "same-origin", cache: "no-store", signal,
    ...(body instanceof FormData ? { body } : body ? { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } } : {}),
  });
  const data = await response.json().catch(() => null);
  if (response.status === 401) window.dispatchEvent(new Event("label-anaya:session-expired"));
  if (!response.ok || !data) throw new ReviewError(data?.error || "Please try again.", data?.code);
  return data;
}

// Keep only revision numbers so a previously visited product resets its filters
// and fetches the newest reviews even when Next preserves the page offscreen.
const revisions = new Map<string, number>();
const updated = "label-anaya:reviews-updated";

export function reviewRevision(productId?: string) {
  return revisions.get(productId ?? "mine") ?? 0;
}

export function subscribeReviews(listener: () => void) {
  window.addEventListener(updated, listener);
  return () => window.removeEventListener(updated, listener);
}

export function invalidateReviews(productId: string) {
  for (const key of [productId, "mine"]) revisions.set(key, reviewRevision(key) + 1);
  window.dispatchEvent(new Event(updated));
}

export function reviewValidation(rating: number, comment: string, title: string) {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return "Choose a star rating.";
  if (Array.from(title.trim()).length > 100) return "Use up to 100 characters for your title.";
  const length = Array.from(comment.trim()).length;
  if (length < 10 || length > 2000) return "Write a review between 10 and 2,000 characters.";
  return "";
}
