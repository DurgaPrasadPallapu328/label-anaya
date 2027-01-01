import { getUsersApiBaseUrl } from "@/backend-api/endpoints";
import { sameOrigin, sessionCookieName } from "@/lib/auth/proxy";

type Scope = "mine" | "upload" | { product: string };
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const fields = new Set(["orderItemId", "rating", "title", "comment", "fit", "imageIds"]);
const filters = new Map([
  ["rating", /^[1-5]$/], ["withPhotos", /^true$/], ["sort", /^(newest|highest|lowest)$/],
  ["page", /^[1-9]\d{0,5}$/], ["limit", /^([1-9]\d?|100)$/],
]);
const messages: Record<string,string> = {
  INVALID_REVIEW: "Check the review fields and try again.",
  NOT_ELIGIBLE: "Only delivered purchases can be reviewed.",
  ALREADY_REVIEWED: "You have already reviewed this product for this order.",
  INVALID_IMAGE: "Choose a JPEG, PNG or WebP up to 5 MB.",
  INVALID_REVIEW_IMAGES: "Please remove the photos and select them again.",
  UPLOAD_FAILED: "Photo upload failed. Please try again.",
};

export async function handleReviews(request: Request, scope: Scope, fetcher: typeof fetch = fetch) {
  const respond = (body: unknown, status: number) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });
  const fail = (error: string, status = 400) => respond({ error }, status);
  const write = request.method === "POST";
  if (write && !sameOrigin(request)) return fail("Invalid request origin.", 403);
  const product = typeof scope === "object" ? scope.product : null;
  if (product !== null && !uuid.test(product)) return fail("Invalid product.");
  const headers = new Headers({ Accept: "application/json" });
  const prefix = sessionCookieName() + "=";
  const token = request.headers.get("cookie")?.split(";").map(v => v.trim()).find(v => v.startsWith(prefix))?.slice(prefix.length);
  if (token && /^[a-f0-9]{64}$/i.test(token)) {
    headers.set("Authorization", "Bearer " + token);
  } else if (write || scope === "mine") {
    return fail("Please sign in again.", 401);
  }
  const base = getUsersApiBaseUrl();
  let path = product ? base.replace(/\/users$/, "") + "/products/" + product + "/reviews" :
    base + "/reviews" + (scope === "upload" ? "/images" : "");
  let body: string | FormData | undefined;
  if (!write) {
    const params = new URL(request.url).searchParams;
    for (const [key,value] of params) {
      const rule = scope === "mine" && key === "productId" ? uuid : filters.get(key);
      if (!rule?.test(value) || params.getAll(key).length !== 1) return fail("Invalid review filters.");
    }
    if (params.size) path += "?" + params;
  } else {
    const upload = scope === "upload";
    const limit = upload ? 5 * 1024 * 1024 + 8192 : 32768;
    if (Number(request.headers.get("content-length")) > limit) return fail("Request too large.", 413);
    try {
      if (upload) {
        const data = await request.formData();
        const image = data.get("image");
        if (!(image instanceof File) || data.getAll("image").length !== 1 || !image.size ||
          image.size > 5 * 1024 * 1024 || !["image/jpeg","image/png","image/webp"].includes(image.type)) return fail(messages.INVALID_IMAGE);
        body = new FormData();
        body.set("image", image, "review-photo");
      } else {
        const raw = await request.text();
        if (raw.length > limit) return fail("Request too large.", 413);
        const input = JSON.parse(raw);
        if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some(k => !fields.has(k))) return fail(messages.INVALID_REVIEW);
        headers.set("Content-Type", "application/json");
        body = JSON.stringify(input);
      }
    } catch { return fail("Invalid review request."); }
  }
  try {
    const res = await fetcher(path, { method: request.method, body, headers, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(60000) });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const code = typeof data?.code === "string" && Object.hasOwn(messages, data.code) ? data.code : "";
      return respond({ code, error: messages[code] ?? (res.status === 429 ? "Please wait before trying again." :
        res.status === 401 ? "Please sign in again." : "Reviews are unavailable. Please try again.") }, res.status);
    }
    if (write ? !uuid.test(scope === "upload" ? data?.image?.id : data?.review?.id) :
      !Array.isArray(data?.reviews) || !Number.isInteger(data?.pagination?.totalPages)) return fail("Unable to confirm the review response.", 502);
    return respond(data, res.status);
  } catch { return fail("Could not reach the reviews service. Please try again.", 503); }
}
