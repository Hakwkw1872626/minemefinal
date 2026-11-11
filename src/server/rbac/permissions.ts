// Единый список прав. Проверка всегда на сервере (requireShopAccess, этап 4).
export const PERMISSIONS = [
  "sales.create", "sales.view", "sales.view_all", "sales.discount", "sales.refund",
  "products.view", "products.create", "products.edit", "products.delete", "products.view_cost",
  "stock.view", "stock.adjust", "stock.writeoff", "stock.inventory",
  "customers.view", "customers.manage",
  "expenses.view", "expenses.create", "expenses.edit", "expenses.delete",
  "reports.view", "reports.view_profit", "reports.export",
  "staff.view", "staff.manage", "roles.manage",
  "shop.settings",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/** Группы для экрана прав доступа (порядок = порядок на экране). */
export const PERMISSION_GROUPS: Record<string, readonly Permission[]> = {
  sales: ["sales.create", "sales.view", "sales.view_all", "sales.discount", "sales.refund"],
  products: ["products.view", "products.create", "products.edit", "products.delete", "products.view_cost"],
  stock: ["stock.view", "stock.adjust", "stock.writeoff", "stock.inventory"],
  customers: ["customers.view", "customers.manage"],
  expenses: ["expenses.view", "expenses.create", "expenses.edit", "expenses.delete"],
  reports: ["reports.view", "reports.view_profit", "reports.export"],
  team: ["staff.view", "staff.manage", "roles.manage"],
  shop: ["shop.settings"],
};

export const SYSTEM_ROLE_ORDER = ["owner", "admin", "seller", "cashier", "stock"];

export type SystemRoleKey = "owner" | "admin" | "seller" | "cashier" | "stock";

export const SYSTEM_ROLES: Record<SystemRoleKey, { nameRu: string; permissions: Permission[] }> = {
  owner: { nameRu: "Владелец", permissions: [...PERMISSIONS] },
  admin: {
    nameRu: "Администратор",
    permissions: PERMISSIONS.filter((p) => p !== "roles.manage" && p !== "shop.settings"),
  },
  seller: {
    nameRu: "Продавец",
    permissions: ["sales.create", "sales.view", "products.view", "stock.view", "customers.view", "customers.manage"],
  },
  cashier: {
    nameRu: "Кассир",
    permissions: ["sales.create", "sales.view", "sales.discount", "products.view", "customers.view", "customers.manage"],
  },
  stock: {
    nameRu: "Складской сотрудник",
    permissions: ["products.view", "products.create", "products.edit", "products.view_cost", "stock.view", "stock.adjust", "stock.writeoff", "stock.inventory"],
  },
};

/** Эффективные права = права роли + индивидуальные выдачи − индивидуальные запреты. */
export function effectivePermissions(rolePerms: string[], granted: string[], revoked: string[]): Set<string> {
  const set = new Set([...rolePerms, ...granted]);
  for (const r of revoked) set.delete(r);
  return set;
}
