-- Индексы для внешних ключей и сортировок (ускоряют отчёты, карточку продажи, возвраты и список товаров).
CREATE INDEX IF NOT EXISTS "SaleItem_saleId_idx" ON "SaleItem"("saleId");
CREATE INDEX IF NOT EXISTS "SaleItemBatch_saleItemId_idx" ON "SaleItemBatch"("saleItemId");
CREATE INDEX IF NOT EXISTS "SaleItemBatch_batchId_idx" ON "SaleItemBatch"("batchId");
CREATE INDEX IF NOT EXISTS "SaleReturn_saleId_idx" ON "SaleReturn"("saleId");
CREATE INDEX IF NOT EXISTS "ReturnItem_returnId_idx" ON "ReturnItem"("returnId");
CREATE INDEX IF NOT EXISTS "ReturnItem_saleItemId_idx" ON "ReturnItem"("saleItemId");
CREATE INDEX IF NOT EXISTS "Product_shopId_deletedAt_createdAt_idx" ON "Product"("shopId", "deletedAt", "createdAt");
