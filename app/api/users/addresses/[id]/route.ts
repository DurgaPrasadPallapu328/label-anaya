import "server-only";
import { handleAddressItem } from "@/lib/auth/address-proxy";

async function handle(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleAddressItem(request, (await context.params).id);
}

export { handle as GET, handle as PATCH, handle as DELETE };
