import "server-only";
import { handleAddressCollection } from "@/lib/auth/address-proxy";

export async function GET(request: Request) {
  return handleAddressCollection(request);
}

export async function POST(request: Request) {
  return handleAddressCollection(request);
}
