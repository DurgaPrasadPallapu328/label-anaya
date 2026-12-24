import "server-only";
import { handleProfile } from "@/lib/auth/profile-proxy";

export async function PATCH(request: Request) {
  return handleProfile(request);
}
