"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { inputCls } from "./ui/primitives";

export function SearchBox({ placeholder }: { placeholder: string }) {
  const router = useRouter(); const path = usePathname(); const sp = useSearchParams();
  const [value, setValue] = useState(sp.get("q") ?? "");
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const id = setTimeout(() => {
      const next = new URLSearchParams(window.location.search);
      if (value.trim()) next.set("q", value.trim()); else next.delete("q");
      next.delete("page");
      const qs = next.toString();
      router.replace(qs ? `${path}?${qs}` : path);
    }, 300);
    return () => clearTimeout(id);
  }, [value, path, router]);
  return (
    <div className="relative">
      <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
      <input type="search" value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder}
        className={inputCls + " pl-11"} enterKeyHint="search" />
    </div>
  );
}
