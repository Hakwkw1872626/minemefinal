#!/usr/bin/env python3
"""Генерирует PostgreSQL DDL из prisma/schema.prisma (офлайн, без schema-engine).

Использование: python3 scripts/gen_migration.py > prisma/migrations/<name>/migration.sql
Затем: npx prisma migrate deploy (на машине с доступом к Supabase).
"""
import re, sys

src = open("prisma/schema.prisma", encoding="utf-8").read()

enums, models = {}, {}
for m in re.finditer(r"^enum (\w+) \{(.*?)^\}", src, re.S | re.M):
    enums[m.group(1)] = [l.strip() for l in m.group(2).strip().splitlines() if l.strip()]

for m in re.finditer(r"^model (\w+) \{(.*?)^\}", src, re.S | re.M):
    models[m.group(1)] = m.group(2)

SCALAR = {"String": "TEXT", "Int": "INTEGER", "BigInt": "BIGINT", "Boolean": "BOOLEAN",
          "DateTime": "TIMESTAMP(3)", "Json": "JSONB"}


def parse_default(attrs, ftype):
    m = re.search(r"@default\((.*?)\)(?=\s|$)", attrs)
    if not m:
        return None
    v = m.group(1).strip()
    if v in ("cuid()", "uuid()", "autoincrement()"):
        return None
    if v == "now()":
        return "CURRENT_TIMESTAMP"
    if v in ("true", "false"):
        return v.upper()
    if v.startswith('"'):
        return "'" + v.strip('"').replace("'", "''") + "'"
    if ftype in enums:
        return "'" + v + "'"
    return v


out = []
for name, vals in enums.items():
    out.append(f'-- CreateEnum\nCREATE TYPE "{name}" AS ENUM (' + ", ".join(f"'{v}'" for v in vals) + ");\n")

tables, fks, indexes = [], [], []
for mname, body in models.items():
    cols, pk_cols = [], []
    rels = []
    for raw in body.splitlines():
        line = raw.split("//")[0].rstrip()
        if not line.strip():
            continue
        s = line.strip()
        if s.startswith("@@"):
            m = re.match(r"@@(unique|index)\(\[(.*?)\]", s)
            if m:
                kind = m.group(1)
                fields = [f.strip() for f in m.group(2).split(",")]
                iname = f"{mname}_{'_'.join(fields)}_{'key' if kind == 'unique' else 'idx'}"
                u = "UNIQUE " if kind == "unique" else ""
                indexes.append(f'-- CreateIndex\nCREATE {u}INDEX "{iname}" ON "{mname}"(' +
                               ", ".join(f'"{f}"' for f in fields) + ");\n")
            continue
        m = re.match(r"^(\w+)\s+(\w+)(\[\])?(\?)?\s*(.*)$", s)
        if not m:
            continue
        fname, ftype, is_list, is_opt, attrs = m.groups()
        if ftype in models:
            rm = re.search(r"@relation\(fields: \[(.*?)\], references: \[(.*?)\](?:, onDelete: (\w+))?", attrs)
            if rm and not is_list:
                rels.append((rm.group(1), rm.group(2), rm.group(3), bool(is_opt), ftype))
            continue
        if ftype not in SCALAR and ftype not in enums:
            continue
        sqltype = SCALAR.get(ftype, f'"{ftype}"')
        if is_list:
            cols.append(f'    "{fname}" {sqltype}[] NOT NULL DEFAULT ARRAY[]::{sqltype}[]')
            continue
        null = "" if is_opt else " NOT NULL"
        d = parse_default(attrs, ftype)
        dd = f" DEFAULT {d}" if d is not None else ""
        cols.append(f'    "{fname}" {sqltype}{null}{dd}')
        if "@id" in attrs:
            pk_cols.append(fname)
        if re.search(r"@unique\b", attrs):
            indexes.append(f'-- CreateIndex\nCREATE UNIQUE INDEX "{mname}_{fname}_key" ON "{mname}"("{fname}");\n')
    cols.append(f'    CONSTRAINT "{mname}_pkey" PRIMARY KEY (' + ", ".join(f'"{c}"' for c in pk_cols) + ")")
    tables.append(f'-- CreateTable\nCREATE TABLE "{mname}" (\n' + ",\n".join(cols) + "\n);\n")
    for lf, rf, od, opt, target in rels:
        action = {"Cascade": "CASCADE", "SetNull": "SET NULL", "Restrict": "RESTRICT"}.get(od or "", "SET NULL" if opt else "RESTRICT")
        fks.append(f'-- AddForeignKey\nALTER TABLE "{mname}" ADD CONSTRAINT "{mname}_{lf}_fkey" FOREIGN KEY ("{lf}") '
                   f'REFERENCES "{target}"("{rf}") ON DELETE {action} ON UPDATE CASCADE;\n')

out += tables + indexes + fks

# ── Ручные ограничения целостности и безопасность Supabase ──
out.append('''-- Integrity checks (деньги и остатки не могут быть отрицательными)
ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_quantity_nonneg" CHECK ("quantity" >= 0);
ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_salePrice_nonneg" CHECK ("salePrice" >= 0);
ALTER TABLE "StockBatch" ADD CONSTRAINT "StockBatch_qtyRemaining_range" CHECK ("qtyRemaining" >= 0 AND "qtyRemaining" <= "qtyReceived");
ALTER TABLE "StockBatch" ADD CONSTRAINT "StockBatch_unitCost_nonneg" CHECK ("unitCost" >= 0);
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_qty_pos" CHECK ("qty" > 0 AND "qtyReturned" >= 0 AND "qtyReturned" <= "qty");
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_total_nonneg" CHECK ("total" >= 0 AND "discountTotal" >= 0);
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_amount_pos" CHECK ("amount" > 0);
''')

rls = "\n".join(f'ALTER TABLE "{t}" ENABLE ROW LEVEL SECURITY;' for t in models)
out.append("-- Supabase: закрываем публичный REST/GraphQL API. Приложение ходит в БД только с сервера\n"
           "-- (роль postgres обходит RLS). Политик для anon/authenticated нет -> доступ запрещён.\n" + rls + "\n")

sys.stdout.write("\n".join(out))
