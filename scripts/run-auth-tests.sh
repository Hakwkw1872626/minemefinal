#!/bin/bash
# Полный локальный прогон: Postgres (PGlite) → миграции → сид → тесты входа → приложение → HTTP-сценарий.
cd "$(dirname "$0")/.."
export DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:54329/postgres?sslmode=disable" DB_POOL_MAX=1 \
  SUPERADMIN_LOGIN=admin SUPERADMIN_PASSWORD=Test-pass-123456 SEED_DEMO=1 \
  SESSION_SECRET="test-secret-test-secret-test-secret-123456" STORAGE_DRIVER=local
echo "=== ПЕРЕВОДЫ ==="; node scripts/check-messages.mjs; R0=$?
echo "=== СБОРКА ==="; npm run build 2>&1 | grep -E "rror|Compiled" | head -3
node scripts/test-db.mjs > /tmp/pg.log 2>&1 & PG=$!
trap 'kill $PG 2>/dev/null; pkill -f "next-server"; pkill -f "next start"' EXIT
sleep 10
npx tsx prisma/seed.ts 2>&1 | grep -vE "^\s+at " | head -3
echo "=== ЛОГИКА ВХОДА ==="; npx tsx scripts/test-auth.ts 2>&1 | grep -vE "^\s+at "; R1=${PIPESTATUS[0]}
npx next start -p 3100 > /tmp/next.log 2>&1 & NX=$!; sleep 6
echo "=== HTTP, фаза 1 ==="; ./scripts/test-http.sh; R2=$?
cp /tmp/next.log /tmp/next1.log; pkill -f "next-server"; pkill -f "next start"; sleep 2
echo "=== ПРОДАЖИ (этап 7) ==="; npx tsx scripts/test-sales.ts 2>&1 | grep -vE "^\s+at "; R6=${PIPESTATUS[0]}
echo "=== ПРИБЫЛЬ (этап 8) ==="; npx tsx scripts/test-profit.ts 2>&1 | grep -vE "^\s+at "; R7=${PIPESTATUS[0]}
echo "=== ИНВАРИАНТЫ СКЛАДА ==="; npx tsx scripts/verify-invariants.ts 2>&1 | grep -vE "^\s+at "; R4=${PIPESTATUS[0]}
npx tsx -e 'import("./src/server/db").then(async({db})=>{await db.user.update({where:{login:"blockme"},data:{status:"BLOCKED"}});await db.$disconnect()})' 2>&1 | grep -i error
npx next start -p 3100 > /tmp/next.log 2>&1 & NX=$!; sleep 6
echo "=== HTTP, фаза 2 ==="; PHASE=2 ./scripts/test-http.sh; R3=$?
echo "=== ПЕРЕВОДЫ В ЛОГЕ ПРИЛОЖЕНИЯ ==="; MISSING=$(cat /tmp/next1.log /tmp/next.log | grep -c MISSING_MESSAGE); if [ "$MISSING" = "0" ]; then echo "✅ пропущенных переводов нет"; R5=0; else echo "❌ пропущено переводов: $MISSING"; cat /tmp/next1.log /tmp/next.log | grep MISSING_MESSAGE | sort -u | head; R5=1; fi
exit $((R0+R1+R2+R3+R4+R5+R6+R7))
