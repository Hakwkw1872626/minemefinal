import "dotenv/config";
import { db } from "../src/server/db";
import { authenticate } from "../src/server/auth/authenticate";
import { checkPasswordPolicy, hashPassword } from "../src/server/auth/password";
import { signSessionToken, verifySessionToken } from "../src/server/auth/token";

let failed = 0;
const ok = (name: string, cond: boolean, extra = "") => { console.log(`${cond ? "✅" : "❌"} ${name} ${extra}`); if (!cond) failed++; };

async function main() {
  // Политика паролей
  ok("пароль: короткий", checkPasswordPolicy("a1") === "short");
  ok("пароль: без цифр", checkPasswordPolicy("abcdefghij") === "weak");
  ok("пароль: без букв", checkPasswordPolicy("12345678") === "weak");
  ok("пароль = логину", checkPasswordPolicy("Login-123", "login-123") === "same_as_login");
  ok("пароль: ок", checkPasswordPolicy("Strong-pass-1") === null);
  ok("пароль: >72 байт", checkPasswordPolicy("a1" + "x".repeat(80)) === "long");

  // Токены
  const tok = await signSessionToken({ uid: "u1", sv: 3 });
  const claims = await verifySessionToken(tok);
  ok("токен: проверка", claims?.uid === "u1" && claims.sv === 3);
  ok("токен: подделка отклонена", (await verifySessionToken(tok.slice(0, -3) + "abc")) === null);
  ok("токен: мусор отклонён", (await verifySessionToken("garbage")) === null && (await verifySessionToken(undefined)) === null);

  // Вход
  const shop = await db.shop.findFirstOrThrow({ where: { name: "Demo Kids" } });
  const role = await db.role.findFirstOrThrow({ where: { shopId: shop.id, key: "seller" } });
  const mk = async (login: string, pw: string, extra: object = {}, member = true) => {
    const u = await db.user.create({ data: { login, passwordHash: await hashPassword(pw), fullName: login, ...extra } });
    if (member) await db.shopMember.create({ data: { shopId: shop.id, userId: u.id, roleId: role.id } });
    return u;
  };
  await mk("seller1", "Seller-pass-1");
  const a = await authenticate("  SELLER1 ", "Seller-pass-1");
  ok("вход: регистр и пробелы в логине", a.ok);
  const bad = await authenticate("seller1", "wrong");
  ok("вход: неверный пароль → invalid", !bad.ok && bad.code === "invalid");
  const unknown = await authenticate("nobody", "x");
  ok("вход: неизвестный логин → тот же invalid", !unknown.ok && unknown.code === "invalid");
  ok("failedLogins вырос", (await db.user.findUniqueOrThrow({ where: { login: "seller1" } })).failedLogins === 1);

  let last: Awaited<ReturnType<typeof authenticate>> = bad;
  for (let i = 0; i < 4; i++) last = await authenticate("seller1", "wrong");
  ok("5 неудач → locked", !last.ok && last.code === "locked" && last.minutes === 15);
  const lockedGood = await authenticate("seller1", "Seller-pass-1");
  ok("верный пароль при блокировке → locked", !lockedGood.ok && lockedGood.code === "locked");
  await db.user.update({ where: { login: "seller1" }, data: { lockedUntil: new Date(Date.now() - 1000) } });
  const unlocked = await authenticate("seller1", "Seller-pass-1");
  ok("после окончания блокировки вход разрешён", unlocked.ok);
  ok("счётчик сброшен", (await db.user.findUniqueOrThrow({ where: { login: "seller1" } })).failedLogins === 0);

  await mk("blocked1", "Block-pass-111", { status: "BLOCKED" });
  const bl = await authenticate("blocked1", "Block-pass-111");
  ok("заблокированный пользователь → blocked", !bl.ok && bl.code === "blocked");
  const blWrong = await authenticate("blocked1", "wrong");
  ok("заблокированный + неверный пароль → invalid (не раскрываем статус)", !blWrong.ok && blWrong.code === "invalid");

  await mk("nomember", "Nomember-pass-1", {}, false);
  const nm = await authenticate("nomember", "Nomember-pass-1");
  ok("без магазина → no_access", !nm.ok && nm.code === "no_access");

  await db.shop.update({ where: { id: shop.id }, data: { status: "BLOCKED" } });
  const sb = await authenticate("seller1", "Seller-pass-1");
  ok("магазин заблокирован → no_access", !sb.ok && sb.code === "no_access");
  await db.shop.update({ where: { id: shop.id }, data: { status: "ACTIVE" } });

  const adm = await authenticate("admin", "Test-pass-123456");
  ok("Super Admin входит без магазина", adm.ok && adm.user.isSuperAdmin);

  const logs = await db.auditLog.count({ where: { action: { in: ["auth.login", "auth.login_failed", "auth.locked"] } } });
  ok("аудит входов записывается", logs >= 8, `(${logs})`);

  // Фикстуры для HTTP-сценария
  await mk("staff1", "Temp-pass-111", { mustChangePassword: true });
  await mk("blockme", "Blockme-pass-1");

  console.log(failed ? `\n${failed} проверок не пройдено` : "\nВсе проверки входа пройдены");
  process.exitCode = failed ? 1 : 0;
}
main().finally(() => db.$disconnect());
