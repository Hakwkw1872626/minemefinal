import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { DomainError } from "@/server/admin/mutations";

export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const LOCAL_DIR = path.join(process.cwd(), ".uploads");

const supa = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim(), key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return url && key ? { url: url.replace(/\/$/, ""), key, bucket: process.env.SUPABASE_BUCKET ?? "product-photos" } : null;
};

/** Тип изображения определяется по содержимому файла, а не по расширению или заявленному типу. */
export function sniffImage(b: Buffer): { ext: "jpg" | "png" | "webp"; mime: string } | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (b.length > 12 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: "png", mime: "image/png" };
  if (b.length > 12 && b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP") return { ext: "webp", mime: "image/webp" };
  return null;
}

/** Сохраняет фото. Supabase Storage — основной вариант; локальная папка — только для разработки. */
export async function saveProductImage(shopId: string, data: Buffer): Promise<string> {
  const kind = sniffImage(data);
  if (!kind) throw new DomainError("image_invalid", 400);
  if (data.length > MAX_IMAGE_BYTES) throw new DomainError("image_too_large", 413);
  const name = `${randomUUID()}.${kind.ext}`;
  const s = supa();
  if (s) {
    const res = await fetch(`${s.url}/storage/v1/object/${s.bucket}/${shopId}/${name}`, {
      method: "POST",
      // Новые ключи Supabase (sb_secret_…) — не JWT, их передают только в apikey; старый service_role (eyJ…) — и в Authorization.
      headers: { apikey: s.key, ...(s.key.startsWith("sb_") ? {} : { Authorization: `Bearer ${s.key}` }), "Content-Type": kind.mime, "x-upsert": "false" },
      body: new Uint8Array(data),
    });
    if (!res.ok) { console.error("[storage]", res.status, await res.text().catch(() => "")); throw new DomainError("storage_failed", 502); }
    return `${s.url}/storage/v1/object/public/${s.bucket}/${shopId}/${name}`;
  }
  // Локальная папка в production запрещена (на хостинге файлы не сохраняются) — только по явному флагу STORAGE_DRIVER=local.
  if (process.env.NODE_ENV === "production" && process.env.STORAGE_DRIVER !== "local") throw new DomainError("storage_not_configured", 503);
  await mkdir(path.join(LOCAL_DIR, shopId), { recursive: true });
  await writeFile(path.join(LOCAL_DIR, shopId, name), data);
  return `/api/files/${shopId}/${name}`;
}

export const FILE_NAME_RE = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;
export async function readLocalImage(shopId: string, name: string) {
  if (!FILE_NAME_RE.test(name) || !/^[a-z0-9]{20,40}$/.test(shopId)) return null;
  try {
    const buf = await readFile(path.join(LOCAL_DIR, shopId, name));
    return { buf, mime: sniffImage(buf)?.mime ?? "application/octet-stream" };
  } catch { return null; }
}

/** В карточку товара можно сохранить только ссылку на наше собственное хранилище этого магазина. */
export function isOwnPhotoUrl(shopId: string, url: string): boolean {
  if (url.startsWith(`/api/files/${shopId}/`)) return FILE_NAME_RE.test(url.slice(`/api/files/${shopId}/`.length));
  const s = supa();
  return !!s && url.startsWith(`${s.url}/storage/v1/object/public/${s.bucket}/${shopId}/`);
}
