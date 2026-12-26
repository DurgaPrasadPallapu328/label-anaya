import { handleReviews } from "@/lib/reviews/proxy";

async function handle(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleReviews(request, { product: (await context.params).id });
}

export { handle as GET, handle as POST };
