// Проверка переводов: одинаковые ключи в ru и uz, нет пустых строк, у каждого права и группы есть подпись.
import { readFileSync } from "node:fs";

const load = (l) => JSON.parse(readFileSync(`messages/${l}.json`, "utf8"));
const flat = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (typeof v === "object" ? flat(v, `${p}${k}.`) : [[`${p}${k}`, v]]));
const ru = new Map(flat(load("ru"))), uz = new Map(flat(load("uz")));
let failed = 0;
const bad = (m) => { console.log("❌", m); failed++; };

for (const k of ru.keys()) if (!uz.has(k)) bad(`нет узбекского перевода: ${k}`);
for (const k of uz.keys()) if (!ru.has(k)) bad(`нет русского перевода: ${k}`);
for (const [l, m] of [["ru", ru], ["uz", uz]]) for (const [k, v] of m) if (!String(v).trim()) bad(`${l}: пустая строка ${k}`);

const src = readFileSync("src/server/rbac/permissions.ts", "utf8");
const perms = [...src.split("export type Permission")[0].matchAll(/"([a-z]+\.[a-z_]+)"/g)].map((m) => m[1]);
for (const p of perms) for (const [l, m] of [["ru", ru], ["uz", uz]]) if (!m.has(`permissions.${p}`)) bad(`${l}: нет подписи права ${p}`);
const groups = [...src.matchAll(/^  (\w+): \[/gm)].map((m) => m[1]);
for (const g of groups) if (!ru.has(`permGroups.${g}`)) bad(`нет названия группы прав ${g}`);
// «Смешивание языков»: узбекские строки не должны содержать кириллицу
for (const [k, v] of uz) if (/[а-яё]/i.test(String(v))) bad(`кириллица в узбекском тексте: ${k}`);

console.log(failed ? `\nПереводы: ${failed} проблем` : `✅ Переводы в порядке: ${ru.size} строк, ${perms.length} прав`);
process.exit(failed ? 1 : 0);
