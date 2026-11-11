// Локальная проверка миграции и сида на встроенном Postgres (PGlite), без Docker и Supabase.
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { readFileSync, readdirSync } from "node:fs";

const pg = await PGlite.create();
const dir = "prisma/migrations";
for (const m of readdirSync(dir).filter((d) => !d.endsWith(".toml")).sort()) {
  await pg.exec(readFileSync(`${dir}/${m}/migration.sql`, "utf8"));
  console.log("applied", m);
}
const server = new PGLiteSocketServer({ db: pg, port: 54329, host: "127.0.0.1" });
await server.start();
console.log("READY");
process.on("SIGTERM", async () => { await server.stop(); process.exit(0); });
setInterval(() => {}, 1 << 30);
