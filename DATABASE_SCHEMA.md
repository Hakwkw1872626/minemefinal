# DATABASE_SCHEMA.md

Полная схема: `prisma/schema.prisma`. Здесь — ключевые решения.

## 1. Изоляция магазинов
- Почти каждая таблица содержит `shopId`.
- Каждый серверный запрос берёт `shopId` **только из сессии/членства** (`ShopMember`), а не из тела запроса.
- Единый серверный хелпер `requireShopAccess(shopId, permission)` вызывается в каждом route handler / server action.
- Super Admin (`User.isSuperAdmin`) — единственный, кто может работать с любым `shopId`.
- Дополнительно (этап безопасности): PostgreSQL Row Level Security как второй барьер.

## 2. Деньги
`BigInt` в сумах (UZS без тийинов). Float не используется нигде.

## 3. Варианты товара
`Product` → много `ProductVariant` (цвет × размер), у каждого свой `quantity` и `salePrice`.
Уникальность: `(productId, sizeId, colorId)`.
Массовое создание вариантов — таблицей в одной транзакции.

## 4. Учёт себестоимости — FIFO через партии
- Каждый приход = новая `StockBatch` (`unitCost`, `qtyRemaining`).
- Продажа списывает из самых старых партий (`ORDER BY receivedAt`), записывая в `SaleItemBatch` какие партии и по какой цене.
- `SaleItem.cogs` = сумма по этим строкам; `Sale.cogsTotal` = сумма по позициям.
- `ProductVariant.quantity` — кэш; инвариант: `quantity = SUM(batch.qtyRemaining)`. На БД: `CHECK (quantity >= 0)`.
- Возврат с `restock=true` возвращает количество в те же партии (по `SaleItemBatch`), по их закупочной цене. Возврат-брак на склад не идёт.
- Смена закупочной цены следующего прихода не влияет на прошлые продажи.

## 5. Атомарная продажа (одна транзакция)
1. Проверка идемпотентности: `Sale.idempotencyKey` уникален → двойное нажатие не создаст вторую продажу.
2. `SELECT ... FOR UPDATE` по вариантам и их партиям.
3. Проверка остатка; при нехватке — откат и понятная ошибка.
4. Списание FIFO, `SaleItemBatch`, `StockMovement(SALE)`, уменьшение `quantity`.
5. Сохранение `Sale` с итогами и снимками названий.
6. `AuditLog`.
7. После коммита — инвалидация кэша Dashboard.

## 6. Формулы
- Выручка = Σ `Sale.total` − Σ `SaleReturn.refundTotal`
- Себестоимость = Σ `Sale.cogsTotal` − Σ `SaleReturn.cogsReturned` (только для restock)
- Валовая прибыль = Выручка − Себестоимость
- Чистая прибыль = Валовая прибыль − Σ `Expense.amount` (где `deletedAt IS NULL`)
- Списание брака (`WRITE_OFF`) = потери по себестоимости партий; учитывается в «корректировках» и вычитается из чистой прибыли.
- Скидка уже входит в `lineTotal`, поэтому прибыль считается корректно.

## 7. Права доступа (RBAC)
Эффективные права = `Role.permissions` + `grantedPerms` − `revokedPerms`.

Ключи (начальный набор):

| Группа | Ключи |
|---|---|
| sales | `sales.create`, `sales.view`, `sales.discount`, `sales.refund`, `sales.view_all` |
| products | `products.view`, `products.create`, `products.edit`, `products.delete`, `products.view_cost` |
| stock | `stock.view`, `stock.adjust`, `stock.writeoff`, `stock.inventory` |
| expenses | `expenses.view`, `expenses.create`, `expenses.edit`, `expenses.delete` |
| reports | `reports.view`, `reports.view_profit`, `reports.export` |
| team | `staff.view`, `staff.manage`, `roles.manage` |
| shop | `shop.settings` |

Пример: роль «Продавец» = `sales.create`, `sales.view`, `products.view`, `stock.view` — без `products.view_cost` и `reports.view_profit`.
Сервер при отсутствии прав не просто прячет поле, а **не отдаёт** закупочную цену и прибыль в ответе API.

## 8. Мягкое удаление и история
Товары, варианты, размеры, цвета, категории, расходы — `deletedAt`. Продажи и движения не удаляются. `SaleItem` хранит снимок названия/размера/цвета.

## 9. Аудит
`AuditLog`: вход, создание/изменение/удаление, продажи, возвраты, изменения прав. Поля `before/after` — JSON.

## 10. Клиенты (необязательно)
`Customer` (имя, телефон, заметка) принадлежит магазину. `Sale.customerId` допускает NULL: обычная продажа проходит без клиента.

## 11. Прочее
- `Shop.saleSeq` — атомарный счётчик номеров продаж (`UPDATE ... SET saleSeq = saleSeq + 1` в транзакции продажи).
- Названия категорий, размеров и цветов хранятся в двух языках (ru и uz-латиница).
- На всех таблицах включён RLS без политик (закрывает публичный API Supabase); CHECK-ограничения защищают остатки и деньги на уровне БД.

## 12. Начальные данные (seed)
- Super Admin (пароль задаётся через env при первом запуске, затем обязательная смена).
- При создании магазина: 5 системных ролей, 21 категория, размеры (месяцы 0–3 … 24–36, рост 50–170, буквы XS–XL, обувь 16–35), базовые цвета.
