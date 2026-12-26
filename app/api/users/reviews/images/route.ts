import { handleReviews } from "@/lib/reviews/proxy";

export function POST(request: Request) {
  return handleReviews(request, "upload");
}
