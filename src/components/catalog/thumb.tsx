import Image from "next/image";

/** Миниатюра товара: Vercel отдаёт уменьшенный WebP (вместо оригинала 1280 px). Локальные файлы (dev) — без оптимизации. */
export function Thumb({ src, size = 80 }: { src: string; size?: number }) {
  return <Image src={src} alt="" width={size} height={size} sizes={`${size}px`} quality={70} unoptimized={src.startsWith("/")} className="h-full w-full object-cover" />;
}
