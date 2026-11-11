"use client";
import { useTranslations } from "next-intl";

export type RoleLite = { id: string; key: string | null; name: string; permissions: string[] };

/** Системные роли переводятся по ключу, свои роли показываются по названию. */
export function useRoleLabel() {
  const tr = useTranslations("roles");
  return (r: { key: string | null; name: string }) => (r.key && tr.has(r.key) ? tr(r.key) : r.name);
}
