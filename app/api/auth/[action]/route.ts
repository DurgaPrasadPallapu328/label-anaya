import "server-only";
import { handleAuth } from "@/lib/auth/proxy";

async function handle(request: Request, context: { params: Promise<{ action: string }> }) {
  return handleAuth(request, (await context.params).action);
}

export { handle as GET, handle as POST, handle as PATCH };
