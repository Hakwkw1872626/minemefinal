import { DomainError } from "@/server/admin/mutations";
import { fail } from "@/lib/http";

/** Единая обработка ошибок API: доменные ошибки → понятный код, остальное → 500 без деталей наружу. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try { return await fn(); }
  catch (e) {
    if (e instanceof DomainError) return fail(e.code, e.status);
    console.error("[api]", e);
    return fail("server", 500);
  }
}
