import type { Prisma } from "@/generated/prisma/client";
import { SYSTEM_ROLES } from "../rbac/permissions";

// ru / uz (латиница). Все справочники потом редактируются владельцем.
export const DEFAULT_CATEGORIES: [string, string][] = [
  ["Футболки", "Futbolkalar"], ["Рубашки", "Ko‘ylaklar"], ["Брюки", "Shimlar"], ["Джинсы", "Jinsilar"],
  ["Шорты", "Shortilar"], ["Куртки", "Kurtkalar"], ["Пальто", "Paltolar"], ["Платья", "Liboslar"],
  ["Юбки", "Yubkalar"], ["Кофты", "Koftalar"], ["Свитера", "Sviterlar"], ["Толстовки", "Tolstovkalar"],
  ["Спортивные костюмы", "Sport kostyumlari"], ["Пижамы", "Pijamalar"], ["Боди", "Bodilar"],
  ["Комбинезоны", "Kombinezonlar"], ["Нижнее белье", "Ichki kiyim"], ["Носки", "Paypoqlar"],
  ["Обувь", "Poyabzal"], ["Головные уборы", "Bosh kiyimlar"], ["Детские аксессуары", "Bolalar aksessuarlari"],
];

export const DEFAULT_COLORS: [string, string, string][] = [
  ["Белый", "Oq", "#FFFFFF"], ["Черный", "Qora", "#111111"], ["Серый", "Kulrang", "#9CA3AF"],
  ["Красный", "Qizil", "#DC2626"], ["Розовый", "Pushti", "#F9A8D4"], ["Синий", "Ko‘k", "#1D4ED8"],
  ["Голубой", "Havorang", "#7DD3FC"], ["Зеленый", "Yashil", "#16A34A"], ["Желтый", "Sariq", "#FACC15"],
  ["Оранжевый", "To‘q sariq", "#F97316"], ["Фиолетовый", "Binafsha", "#7C3AED"],
  ["Коричневый", "Jigarrang", "#92400E"], ["Бежевый", "Bej", "#E7D8BD"], ["Разноцветный", "Ko‘p rangli", "#A78BFA"],
];

type SizeRow = { sizeGroup: "MONTHS" | "HEIGHT" | "LETTER" | "SHOE"; label: string; labelUz: string; sort: number };

export function buildDefaultSizes(): SizeRow[] {
  const rows: SizeRow[] = [];
  let sort = 0;
  for (const [a, b] of [[0, 3], [3, 6], [6, 9], [9, 12], [12, 18], [18, 24], [24, 36]]) {
    rows.push({ sizeGroup: "MONTHS", label: `${a}–${b} мес`, labelUz: `${a}–${b} oy`, sort: sort++ });
  }
  for (const h of [50, 56, 62, 68, 74, 80, 86, 92, 98, 104, 110, 116, 122, 128, 134, 140, 146, 152, 158, 164, 170]) {
    rows.push({ sizeGroup: "HEIGHT", label: String(h), labelUz: String(h), sort: sort++ });
  }
  for (const l of ["XS", "S", "M", "L", "XL"]) rows.push({ sizeGroup: "LETTER", label: l, labelUz: l, sort: sort++ });
  for (let n = 16; n <= 35; n++) rows.push({ sizeGroup: "SHOE", label: String(n), labelUz: String(n), sort: sort++ });
  return rows;
}

/** Создаёт стартовые роли и справочники нового магазина. Вызывать внутри транзакции. */
export async function provisionShopDefaults(tx: Prisma.TransactionClient, shopId: string) {
  await tx.role.createMany({
    data: Object.entries(SYSTEM_ROLES).map(([key, r]) => ({
      shopId, key, name: r.nameRu, isSystem: true, permissions: r.permissions,
    })),
  });
  await tx.category.createMany({
    data: DEFAULT_CATEGORIES.map(([name, nameUz], i) => ({ shopId, name, nameUz, sort: i })),
  });
  await tx.size.createMany({ data: buildDefaultSizes().map((s) => ({ shopId, ...s })) });
  await tx.color.createMany({ data: DEFAULT_COLORS.map(([name, nameUz, hex]) => ({ shopId, name, nameUz, hex })) });
}
