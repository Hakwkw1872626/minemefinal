# Настройка Supabase (один раз, ~10 минут)

1. **Создайте проект** на supabase.com. Регион — ближайший к Узбекистану (например, Frankfurt / eu-central). Запишите пароль БД.
2. **Скопируйте строки подключения:** Project Settings → Database → Connection string.
   - *Transaction pooler* (порт 6543) → `DATABASE_URL` (для приложения).
   - *Session pooler* или Direct (порт 5432) → `DIRECT_URL` (для миграций).
3. **Создайте `.env`** из `.env.example`, вставьте строки, задайте `SUPERADMIN_LOGIN` и надёжный `SUPERADMIN_PASSWORD` (≥ 10 символов).
   В `.env` задайте и `SESSION_SECRET`: `openssl rand -base64 48` (без него вход не работает).
4. **Установка и миграция:**
   ```bash
   npm install            # postinstall сам выполнит prisma generate
   npm run db:migrate     # применит prisma/migrations (21 таблица, CHECK-ограничения, RLS)
   npm run db:seed        # создаст Super Admin (повторный запуск безопасен)
   npm run dev
   ```
5. **Проверка:** откройте `http://localhost:3000/api/health` → `{"status":"ok","db":true,...}`.
6. **Storage (фото товаров):** Storage → New bucket → название `product-photos`, включите **Public bucket**. Ключ `service_role` кладите только в серверный `.env`, никогда в клиентский код. На хостинге не включайте `STORAGE_DRIVER=local`.
7. **Обновление версии:** при каждом получении новой версии проекта снова выполните `npm install` и `npm run db:migrate` (применятся только новые миграции).

## Безопасность Supabase
- Во всех таблицах включён **Row Level Security без политик**: публичный API Supabase (anon key) не сможет прочитать ничего. Приложение ходит в БД только с сервера.
- Проверка прав и изоляция магазинов выполняются в серверном коде (этап 4), RLS — дополнительный барьер.
- Пароль БД и `service_role` не коммитьте. `.env` уже в `.gitignore`.
- После первого входа смените пароль Super Admin.

## Заметка о миграциях
В среде разработки не было доступа к движку миграций Prisma, поэтому `migration.sql` сгенерирован скриптом `scripts/gen_migration.py` из `schema.prisma` и проверен на реальном Postgres (PGlite): `npm run db:test`.
Если при будущем `prisma migrate dev` Prisma покажет расхождение (drift) из-за ручных CHECK-ограничений, это ожидаемо; такие ограничения хранятся в миграции намеренно.
**Правило:** изменили `schema.prisma` → `npm run db:gen-sql` покажет новую схему целиком; для инкрементальных изменений создавайте новую папку миграции через `prisma migrate dev` на своей машине.

## Фото товаров не загружаются — что проверить
Текст ошибки в приложении подсказывает причину:
- **«Хранилище фото не настроено»** — в Vercel (Settings → Environment Variables) нет `NEXT_PUBLIC_SUPABASE_URL` (вида `https://xxxx.supabase.co`) или `SUPABASE_SERVICE_ROLE_KEY`. Добавьте для Production и сделайте Redeploy.
- **«Не удалось сохранить фото»** — Supabase отклонил загрузку. Причина видна в Vercel → Logs по строке `[storage]`: 404 / «Bucket not found» — нет bucket с именем `product-photos` (или другое имя: тогда задайте `SUPABASE_BUCKET`); 401/403 — неверный ключ (нужен `service_role`/secret, не `anon`).
- **«Фото слишком большое»** — лимит 3 МБ (на телефоне фото сжимается автоматически).
После изменения переменных на Vercel обязательно Redeploy.
