import { handleReviews } from "@/lib/reviews/proxy";

export function GET(request: Request) {
  return handleReviews(request, "mine");
}
