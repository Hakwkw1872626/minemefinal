/** Графики на чистом SVG/CSS: рисуются на сервере, без библиотек, хорошо печатаются и читаются на телефоне. */
export const PALETTE = ["#db2777", "#8b5cf6", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#64748b"];

/** Короткая запись денег для осей: 1,2 млн / 350 тыс */
export function shortMoney(v: number, locale: string) {
  const uz = locale === "uz";
  const a = Math.abs(v), sign = v < 0 ? "−" : "";
  const f = (x: number) => String(Math.round(x * 10) / 10).replace(".", ",");
  if (a >= 1_000_000) return `${sign}${f(a / 1_000_000)} ${uz ? "mln" : "млн"}`;
  if (a >= 1_000) return `${sign}${f(a / 1_000)} ${uz ? "ming" : "тыс"}`;
  return `${sign}${a}`;
}

/** Столбцы по дням: сетка, подписи оси, лучший день и последний день выделены. */
export function ColumnChart({ data, format, short, bestLabel }: {
  data: { label: string; value: number }[]; format: (v: number) => string; short: (v: number) => string; bestLabel: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const bestIdx = data.reduce((b, d, i) => (d.value > data[b].value ? i : b), 0);
  const step = Math.ceil(data.length / 7);
  return (
    <div role="img" aria-label={data.map((d) => `${d.label}: ${format(d.value)}`).join(", ")}>
      <div className="flex gap-2">
        <div className="flex h-44 w-12 shrink-0 flex-col justify-between text-right text-[10px] leading-none text-muted">
          <span>{short(max)}</span><span>{short(max / 2)}</span><span>0</span>
        </div>
        <div className="relative h-44 min-w-0 flex-1">
          <div className="absolute inset-0 flex flex-col justify-between" aria-hidden>
            {[0, 1, 2].map((i) => <div key={i} className="border-t border-dashed border-line" />)}
          </div>
          <div className="absolute inset-0 flex items-end gap-1 pt-4">
            {data.map((d, i) => {
              const h = Math.max(d.value > 0 ? 3 : 0, (Math.max(0, d.value) / max) * 100);
              const best = i === bestIdx && d.value > 0;
              return (
                <div key={d.label} className="relative flex h-full min-w-0 flex-1 items-end" title={`${d.label}: ${format(d.value)}`}>
                  {best && <span className="num absolute left-1/2 z-10 -translate-x-1/2 whitespace-nowrap text-[10px] font-bold text-brand" style={{ bottom: `calc(${h}% + 2px)` }}>{short(d.value)}</span>}
                  <div className="w-full rounded-t-lg" style={{ height: `${h}%`, background: best ? "var(--brand)" : "color-mix(in srgb, var(--brand) 45%, transparent)" }} />
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="ml-14 mt-1.5 flex gap-1 text-[10px] text-muted">
        {data.map((d, i) => <div key={d.label} className="min-w-0 flex-1 text-center">{i % step === 0 || i === data.length - 1 ? d.label.slice(8) + "." + d.label.slice(5, 7) : ""}</div>)}
      </div>
      {data[bestIdx]?.value > 0 && <p className="mt-3 rounded-xl bg-brand-soft px-3 py-2 text-xs font-medium text-brand">{bestLabel}: {data[bestIdx].label.slice(8)}.{data[bestIdx].label.slice(5, 7)} — {format(data[bestIdx].value)}</p>}
    </div>
  );
}

/** Кольцевая диаграмма с понятной легендой (доля в %, сумма). */
export function Donut({ items, format, totalLabel }: { items: { name: string; value: number; sub?: string }[]; format: (v: number) => string; totalLabel: string }) {
  const list = items.filter((i) => i.value > 0);
  const total = list.reduce((s, i) => s + i.value, 0);
  const R = 42, C = 2 * Math.PI * R;
  let acc = 0;
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <svg viewBox="0 0 120 120" className="h-36 w-36 shrink-0 -rotate-90" role="img" aria-label={list.map((i) => `${i.name}: ${format(i.value)}`).join(", ")}>
        <circle cx="60" cy="60" r={R} fill="none" stroke="var(--surface-2)" strokeWidth="16" />
        {list.map((i, k) => {
          const len = (i.value / total) * C; const off = -acc; acc += len;
          return <circle key={i.name} cx="60" cy="60" r={R} fill="none" stroke={PALETTE[k % PALETTE.length]} strokeWidth="16" strokeDasharray={`${Math.max(0, len - (list.length > 1 ? 1.5 : 0))} ${C}`} strokeDashoffset={off} />;
        })}
        <g transform="rotate(90 60 60)" textAnchor="middle" fill="var(--fg)">
          <text x="60" y="56" fontSize="7" fill="var(--muted)">{totalLabel}</text>
          <text x="60" y="69" fontSize="9.5" fontWeight="700">{format(total).replace(/\u00A0(сум|so‘m)$/, "")}</text>
        </g>
      </svg>
      <ul className="w-full min-w-0 flex-1 space-y-2">
        {list.map((i, k) => (
          <li key={i.name} className="flex items-center gap-2.5 text-sm">
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: PALETTE[k % PALETTE.length] }} />
            <span className="min-w-0 flex-1 truncate">{i.name}{i.sub && <span className="text-xs text-muted"> · {i.sub}</span>}</span>
            <span className="num shrink-0 font-bold">{Math.round((i.value / total) * 100)}%</span>
            <span className="num hidden shrink-0 text-xs text-muted sm:inline">{format(i.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Рейтинг горизонтальными полосами (топ товаров, продавцы). */
export function RankBars({ items, format }: { items: { name: string; value: number; sub?: string }[]; format: (v: number) => string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ol className="space-y-3">
      {items.map((i, k) => (
        <li key={i.name + k}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[11px] font-bold text-brand">{k + 1}</span><span className="truncate font-medium">{i.name}</span></span>
            <span className="num shrink-0 font-bold">{format(i.value)}</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full" style={{ width: `${Math.max(3, (i.value / max) * 100)}%`, background: PALETTE[k % PALETTE.length] }} /></div>
          {i.sub && <p className="mt-0.5 text-xs text-muted">{i.sub}</p>}
        </li>
      ))}
    </ol>
  );
}
