import "server-only";
import { handleAddressDefault } from "@/lib/auth/address-proxy";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleAddressDefault(request, (await context.params).id);
}
