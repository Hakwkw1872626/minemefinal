import type { getRefs } from "./queries";

type Refs = Awaited<ReturnType<typeof getRefs>>;

/** Справочники для интерфейса: названия на текущем языке (узбекское название, если задано). */
export function localizeRefs(r: Refs, locale: string) {
  const uz = locale === "uz";
  return {
    categories: r.categories.map((c) => ({ id: c.id, label: uz && c.nameUz ? c.nameUz : c.name })),
    sizes: r.sizes.map((s) => ({ id: s.id, group: s.sizeGroup, label: uz && s.labelUz ? s.labelUz : s.label })),
    colors: r.colors.map((c) => ({ id: c.id, label: uz && c.nameUz ? c.nameUz : c.name, hex: c.hex })),
  };
}
export type LocalRefs = ReturnType<typeof localizeRefs>;
