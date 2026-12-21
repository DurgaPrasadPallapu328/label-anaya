import { unstable_rethrow } from "next/navigation";
import type { Category } from "@/lib/categories";
import { API } from "./endpoints";

type CategoryResult =
  | { success: true; data: Category[] }
  | { success: false; message: string };

const fallback = "Unable to load categories. Please try again.";

export async function getCategories(): Promise<CategoryResult> {
  try {
    if (!API.categories) throw new Error("BACKEND_API_URL is not configured");

    const response = await fetch(API.categories, { cache: "no-store" });
    const result = await response.json();

    if (!response.ok || result?.success === false) {
      const message = result?.message;
      return {
        success: false,
        message: typeof message === "string" && message.trim() ? message : fallback,
      };
    }

    if (!Array.isArray(result?.data)) {
      return { success: false, message: fallback };
    }

    return { success: true, data: result.data };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Categories API error:", error);
    return { success: false, message: fallback };
  }
}
