import { request } from "@/backend-api/request";

export async function GET() {
  const result = await request("health", body => {
    if (!body || typeof body !== "object" || !("status" in body) || body.status !== "ok") {
      throw new Error("Unexpected health status");
    }
    return { status: "ok" };
  });
  return result.success
    ? Response.json(result.data)
    : Response.json({ status: "unavailable" }, { status: 503 });
}
