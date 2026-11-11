import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// Приложение подключается к Supabase через пулер (DATABASE_URL, порт 6543, transaction mode).
// Только серверный код! Ключ service_role и DATABASE_URL никогда не попадают в браузер.
function createClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  const adapter = new PrismaPg({
    connectionString,
    // Пулер Supabase (транзакционный режим) сам ограничивает соединения к Postgres, поэтому на инстанс
    // можно держать несколько параллельных соединений: страницы выполняют по 5–10 запросов одновременно.
    max: Number(process.env.DB_POOL_MAX ?? 10),
    idleTimeoutMillis: 20_000,        // не держим мёртвые соединения в serverless
    connectionTimeoutMillis: 8_000,   // быстрая ошибка вместо бесконечного ожидания
    keepAlive: true,
    allowExitOnIdle: true,
    ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : undefined,
  });
  return new PrismaClient({ adapter });
}

const g = globalThis as unknown as { prisma?: PrismaClient };

function getClient(): PrismaClient {
  if (!g.prisma) g.prisma = createClient();
  return g.prisma;
}

// Ленивая инициализация: подключение создаётся при первом запросе (сборка Next не требует БД).
export const db: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
