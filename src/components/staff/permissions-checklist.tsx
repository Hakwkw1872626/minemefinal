"use client";
import { useTranslations } from "next-intl";
import { Lock } from "lucide-react";
import { Switch } from "@/components/ui/client";
import { PERMISSION_GROUPS } from "@/server/rbac/permissions";

/** Список прав с переключателями. Нельзя включить право, которого нет у самого выдающего (allowed). */
export function PermissionsChecklist({ value, onChange, allowed }: { value: string[]; onChange: (v: string[]) => void; allowed: string[] }) {
  const tp = useTranslations("permissions");
  const tg = useTranslations("permGroups");
  const ts = useTranslations("staff");
  const set = new Set(value); const can = new Set(allowed);
  const toggle = (p: string, on: boolean) => onChange(on ? [...value, p] : value.filter((x) => x !== p));
  return (
    <div className="space-y-4">
      {Object.entries(PERMISSION_GROUPS).map(([group, perms]) => (
        <div key={group}>
          <p className="mb-1.5 px-1 text-xs font-bold uppercase tracking-wide text-muted">{tg(group)}</p>
          <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
            {perms.map((p) => {
              return (
                <div key={p} className="flex min-h-12 items-center justify-between gap-3 bg-surface px-4 py-2">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    {tp(p)}
                    {!can.has(p) && <span title={ts("lockedPerm")}><Lock size={13} className="text-muted" /></span>}
                  </span>
                  <Switch checked={set.has(p)} onChange={(v) => toggle(p, v)} disabled={!can.has(p)} label={tp(p)} />
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
