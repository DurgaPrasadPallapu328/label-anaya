import { io } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { API } from "./endpoints";

type Result<T> = { success: true; data: T } | { success: false; message: string };

export async function request<T>(
  resource: keyof typeof API,
  parse: (body: unknown) => T,
): Promise<Result<T>> {
  const fallback = "Unable to load " + resource + ". Please try again.";
  try {
    await io();
    const response = await fetch(API[resource], {
      cache: "no-store",
      signal: AbortSignal.timeout(90000),
    });
    const body = await response.json();
    if (!response.ok || body?.success === false) {
      const message = body?.message;
      return { success: false, message: typeof message === "string" && message.trim() ? message : fallback };
    }
    return { success: true, data: parse(body) };
  } catch (error) {
    unstable_rethrow(error);
    console.error("API request failed:", resource, error instanceof Error ? error.name : "unknown");
    return { success: false, message: fallback };
  }
}

export function records(body: unknown): Record<string, unknown>[] {
  if (!body || typeof body !== "object" || !("data" in body) || !Array.isArray(body.data)
    || !body.data.every(item => item && typeof item === "object")) {
    throw new Error("Invalid catalog response");
  }
  return body.data;
}

export function required(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) throw new Error("Missing catalog field");
  return value;
}
