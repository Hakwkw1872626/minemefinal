"use client";
import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Camera, ImagePlus, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { useErrorText } from "@/lib/use-error-text";

/** Фото сжимается прямо на телефоне (до 1280 px, JPEG), чтобы не тратить мобильный трафик. */
async function compress(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("compress"))), "image/jpeg", 0.82));
}

export function PhotoUpload({ shopId, value, onChange }: { shopId: string; value: string | null; onChange: (url: string | null) => void }) {
  const t = useTranslations("catalog");
  const errText = useErrorText();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true); setError(null);
    try {
      const blob = await compress(file).catch(() => file);
      const fd = new FormData(); fd.append("file", blob, "photo.jpg");
      const res = await fetch(`/api/shops/${shopId}/photos`, { method: "POST", body: fd });
      const data = await res.json();
      if (data.ok) onChange(data.url); else setError(errText(data.code));
    } catch { setError(errText("network")); }
    setBusy(false);
    if (input.current) input.current.value = "";
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-4">
        <div className="relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-dashed border-line bg-surface-2 text-muted">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {value ? <img src={value} alt="" className="h-full w-full object-cover" /> : <Camera size={28} />}
          {busy && <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-white"><Loader2 className="animate-spin" /></div>}
        </div>
        <div className="flex flex-col gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={() => input.current?.click()} disabled={busy}>
            <ImagePlus size={16} />{busy ? t("uploading") : value ? t("changePhoto") : t("addPhoto")}
          </Button>
          {value && !busy && <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)}><X size={16} />{t("removePhoto")}</Button>}
        </div>
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
