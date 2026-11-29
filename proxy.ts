import { NextResponse, type NextRequest } from "next/server";
import { getCategories } from "@/lib/category-api";
import { products } from "@/lib/products";

export async function proxy(request: NextRequest) {
  const slug = request.nextUrl.pathname.split("/")[2];

  let valid: boolean;

  if (request.nextUrl.pathname.startsWith("/products/")) {
    valid = products.some((product) => product.slug === slug);
  } else {
    try {
      const categories = await getCategories();

      valid = categories.some(
        (category) => category.slug === slug
      );
    } catch (error) {
      console.error("Category validation failed:", error);

      return new NextResponse(
        "Service temporarily unavailable",
        { status: 503 }
      );
    }
  }

  if (!valid) {
    return NextResponse.rewrite(
      new URL("/404", request.url),
      { status: 404 }
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/shop/:category", "/products/:slug"],
};