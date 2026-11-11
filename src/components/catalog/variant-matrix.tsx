"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { Button, Input, cx } from "@/components/ui/primitives";

export type Opt = { id: string; label: string; group?: string; hex?: string | null };
export type MatrixRow = { key: string; colorId: string; sizeId: string; quantity: string; salePrice: string; unitCost: string };

const GROUP_ORDER = ["MONTHS", "HEIGHT", "LETTER", "SHOE", "CUSTOM"];
const digits = (v: string) => v.replace(/\D/g, "").slice(0, 11);
const num = (e: React.ChangeEvent<HTMLInputElement>) => digits(e.target.value);

function Chip({ on, children, onClick, disabled }: { on: boolean; children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" aria-pressed={on} disabled={disabled} onClick={onClick}
      className={cx("flex h-10 min-w-12 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-semibold transition disabled:opacity-40",
        on ? "border-brand bg-brand-soft text-brand" : "border-line bg-surface text-fg")}>
      {on && <Check size={14} />}{children}
    </button>
  );
}

/** Выбор цветов и размеров → таблица вариантов. Каждый вариант (цвет + размер) имеет свой остаток и цену. */
export function VariantMatrix({ colors, sizes, canCost, blocked, rows, onChange }:
  { colors: Opt[]; sizes: Opt[]; canCost: boolean; blocked?: Set<string>; rows: MatrixRow[]; onChange: (rows: MatrixRow[]) => void }) {
  const t = useTranslations("catalog"); const tg = useTranslations("sizeGroups");
  const [selColors, setSelColors] = useState<string[]>([]);
  const [selSizes, setSelSizes] = useState<string[]>([]);
  const [def, setDef] = useState({ quantity: "", salePrice: "", unitCost: "" });

  function rebuild(cs: string[], ss: string[]) {
    const old = new Map(rows.map((r) => [r.key, r]));
    const next: MatrixRow[] = [];
    for (const c of cs) for (const s of ss) {
      const key = `${c}:${s}`;
      if (blocked?.has(`${s}:${c}`)) continue;
      next.push(old.get(key) ?? { key, colorId: c, sizeId: s, quantity: def.quantity, salePrice: def.salePrice, unitCost: def.unitCost });
    }
    onChange(next);
  }
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const pickColor = (id: string) => { const n = toggle(selColors, id); setSelColors(n); rebuild(n, selSizes); };
  const pickSize = (id: string) => { const n = toggle(selSizes, id); setSelSizes(n); rebuild(selColors, n); };
  const setRow = (key: string, patch: Partial<MatrixRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const applyAll = () => onChange(rows.map((r) => ({
    ...r, quantity: def.quantity !== "" ? def.quantity : r.quantity, salePrice: def.salePrice !== "" ? def.salePrice : r.salePrice, unitCost: def.unitCost !== "" ? def.unitCost : r.unitCost,
  })));

  const colorById = new Map(colors.map((c) => [c.id, c])), sizeById = new Map(sizes.map((s) => [s.id, s]));
  const groups = GROUP_ORDER.map((g) => ({ g, items: sizes.filter((s) => s.group === g) })).filter((x) => x.items.length);
  const byColor = selColors.map((c) => ({ c, list: rows.filter((r) => r.colorId === c) })).filter((x) => x.list.length);

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-sm font-semibold">{t("colorsPick")}</p>
        <div className="flex flex-wrap gap-2">
          {colors.map((c) => (
            <Chip key={c.id} on={selColors.includes(c.id)} onClick={() => pickColor(c.id)}>
              <span className="h-3.5 w-3.5 rounded-full border border-black/15" style={{ background: c.hex ?? "#ccc" }} />{c.label}
            </Chip>
          ))}
        </div>
      </div>
      <div className="space-y-3">
        <p className="text-sm font-semibold">{t("sizesPick")}</p>
        {groups.map(({ g, items }) => (
          <div key={g}>
            <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">{tg(g)}</p>
            <div className="flex flex-wrap gap-2">{items.map((s) => <Chip key={s.id} on={selSizes.includes(s.id)} onClick={() => pickSize(s.id)}>{s.label}</Chip>)}</div>
          </div>
        ))}
      </div>

      <div className="space-y-3 rounded-2xl bg-surface-2 p-4">
        <p className="text-sm font-semibold">{t("defaults")}</p>
        <div className={cx("grid gap-2", canCost ? "grid-cols-3" : "grid-cols-1")}>
          {canCost && <label className="space-y-1"><span className="text-xs text-muted">{t("qty")}</span><Input inputMode="numeric" value={def.quantity} onChange={(e) => setDef({ ...def, quantity: num(e) })} className="h-11 px-3" /></label>}
          <label className="space-y-1"><span className="text-xs text-muted">{t("price")}</span><Input inputMode="numeric" value={def.salePrice} onChange={(e) => setDef({ ...def, salePrice: num(e) })} className="h-11 px-3" /></label>
          {canCost && <label className="space-y-1"><span className="text-xs text-muted">{t("cost")}</span><Input inputMode="numeric" value={def.unitCost} onChange={(e) => setDef({ ...def, unitCost: num(e) })} className="h-11 px-3" /></label>}
        </div>
        <Button type="button" size="sm" variant="soft" onClick={applyAll} disabled={!rows.length}>{t("applyAll")}</Button>
        {!canCost && <p className="text-xs text-muted">{t("costHidden")}</p>}
      </div>

      {byColor.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-4 text-center text-sm text-muted">{t("noRows")}</p>
      ) : (
        <div className="space-y-3">
          {byColor.map(({ c, list }) => (
            <div key={c} className="overflow-hidden rounded-2xl border border-line">
              <div className="flex items-center gap-2 bg-surface-2 px-4 py-2.5 text-sm font-bold">
                <span className="h-3.5 w-3.5 rounded-full border border-black/15" style={{ background: colorById.get(c)?.hex ?? "#ccc" }} />{colorById.get(c)?.label}
              </div>
              <div className="divide-y divide-line bg-surface">
                {list.map((r) => (
                  <div key={r.key} className="space-y-1.5 px-3 py-3">
                    <p className="text-sm font-bold">{sizeById.get(r.sizeId)?.label}</p>
                    <div className={cx("grid gap-2", canCost ? "grid-cols-3" : "grid-cols-1")}>
                      {canCost && <label className="space-y-0.5"><span className="text-[11px] text-muted">{t("qty")}</span><Input inputMode="numeric" value={r.quantity} onChange={(e) => setRow(r.key, { quantity: num(e) })} className="h-11 px-2 text-center" /></label>}
                      <label className="space-y-0.5"><span className="text-[11px] text-muted">{t("price")}</span><Input inputMode="numeric" value={r.salePrice} onChange={(e) => setRow(r.key, { salePrice: num(e) })} className="h-11 px-2 text-center" /></label>
                      {canCost && <label className="space-y-0.5"><span className="text-[11px] text-muted">{t("cost")}</span><Input inputMode="numeric" value={r.unitCost} onChange={(e) => setRow(r.key, { unitCost: num(e) })} className="h-11 px-2 text-center" /></label>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export const rowsToPayload = (rows: MatrixRow[], canCost: boolean) =>
  rows.map((r) => ({ sizeId: r.sizeId, colorId: r.colorId, salePrice: Number(r.salePrice || 0), quantity: canCost ? Number(r.quantity || 0) : 0, unitCost: canCost ? Number(r.unitCost || 0) : 0 }));
