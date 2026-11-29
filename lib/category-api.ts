import type { Category } from "@/lib/categories";

export async function getCategories(): Promise<Category[]> {
  const baseUrl = process.env.BACKEND_API_URL;

  if (!baseUrl) {
    throw new Error("BACKEND_API_URL is not configured");
  }

  const response = await fetch(`${baseUrl}/categories`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `Failed to fetch categories: ${response.status}`
    );
  }

  const result: { data: Category[] } = await response.json();

  return result.data;
}