# MineMe — управление магазинами детской одежды

Next.js · TypeScript · Tailwind · Prisma 7 · Supabase (PostgreSQL). Mobile-first, ru / uz (латиница), UZS.

Начало работы: **SUPABASE_SETUP.md**. Статус: **PROJECT_STATUS.md**. План: **IMPLEMENTATION_PLAN.md**. БД: **DATABASE_SCHEMA.md**.

| Команда | Что делает |
|---|---|
| `npm run db:migrate` | применяет миграции к Supabase |
| `npm run db:seed` | создаёт Super Admin (`SEED_DEMO=1` — ещё и демо-магазин) |
| `npm run db:test` | проверяет ограничения БД локально (PGlite, без интернета) |
| `npm run test:auth` | полный локальный прогон: БД → сид → тесты входа → HTTP-сценарий |
| `npx tsx scripts/dev-demo-data.ts` | демо-продажи/расходы/склад для разработки (только локально) |
| `npm run test:i18n` | проверка переводов ru / uz |
| `npm run typecheck` / `npm run build` | проверка типов / сборка |

Новый магазин получает роли, 21 категорию, размеры (мес. / рост / буквы / обувь), цвета — через `provisionShopDefaults()` в `src/server/seed/shop-defaults.ts`.
