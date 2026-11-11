import { shopApi } from "@/server/rbac/access";
import { MAX_IMAGE_BYTES, saveProductImage } from "@/server/storage";
import { fail, json } from "@/lib/http";
import { handle } from "@/lib/api-route";

export async function POST(req: Request, ctx: { params: Promise<{ shopId: string }> }) {
  return handle(async () => {
    const { shopId } = await ctx.params;
    const g = await shopApi(req, shopId, "products.view"); if (!g.ok) return g.error;
    if (!g.access.perms.has("products.create") && !g.access.perms.has("products.edit")) return fail("forbidden", 403);
    if (Number(req.headers.get("content-length") ?? 0) > MAX_IMAGE_BYTES + 64 * 1024) return fail("image_too_large", 413);
    let file: FormDataEntryValue | null = null;
    try { file = (await req.formData()).get("file"); } catch { return fail("image_invalid", 400); }
    if (!(file instanceof File)) return fail("image_invalid", 400);
    const url = await saveProductImage(shopId, Buffer.from(await file.arrayBuffer()));
    return json({ ok: true, url }, 201);
  });
}
