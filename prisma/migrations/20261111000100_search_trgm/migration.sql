-- Быстрый поиск товаров «содержит» (ILIKE %текст%) по названию, артикулу и бренду.
-- Блок защищён: если расширение pg_trgm недоступно, миграция не падает (поиск просто работает без индекса).
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
  CREATE INDEX IF NOT EXISTS "Product_name_trgm_idx"  ON "Product" USING gin ("name"  gin_trgm_ops);
  CREATE INDEX IF NOT EXISTS "Product_sku_trgm_idx"   ON "Product" USING gin ("sku"   gin_trgm_ops);
  CREATE INDEX IF NOT EXISTS "Product_brand_trgm_idx" ON "Product" USING gin ("brand" gin_trgm_ops);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_trgm недоступен, индексы поиска пропущены: %', SQLERRM;
END $$;
