/** Запросы из браузера: единый формат результата, сетевые ошибки не бросают исключений. */
export type ApiResult<T = Record<string, unknown>> = ({ ok: true } & T) | { ok: false; code: string; minutes?: number };

export async function api<T = Record<string, unknown>>(path: string, method: "POST" | "PATCH" | "DELETE", body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
    return (await res.json()) as ApiResult<T>;
  } catch {
    return { ok: false, code: "network" };
  }
}
