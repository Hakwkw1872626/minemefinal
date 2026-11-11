#!/bin/bash
# HTTP-сценарий авторизации против запущенного приложения. BASE по умолчанию http://localhost:3100
BASE=${BASE:-http://localhost:3100}; FAILED=0; J=/tmp/jar
chk() { if [ "$2" = "$3" ]; then echo "✅ $1"; else echo "❌ $1 (ожидалось '$3', получено '$2')"; FAILED=$((FAILED+1)); fi; }
has() { if echo "$2" | grep -qiF -- "$3"; then echo "✅ $1"; else echo "❌ $1 (нет '$3')"; FAILED=$((FAILED+1)); fi; }
post() { curl -s -m 30 -X POST "$BASE$1" -H "Origin: $BASE" -H "Content-Type: application/json" -d "$2" "${@:3}"; }
code() { curl -s -m 30 -o /dev/null -w "%{http_code}" "$@"; }
go() { local out l; out=$(curl -s -m 30 -i "$@"); l=$(echo "$out" | tr -d '\r' | grep -i '^location:' | head -1 | sed 's/^[Ll]ocation: *//');
  [ -z "$l" ] && l=$(echo "$out" | grep -oE 'http-equiv="refresh" content="[0-9]+;url=[^"]+' | head -1 | sed -E 's/.*url=//'); echo "${l#$BASE}"; }
loc() { local p; p=$(go "$@"); [ -n "$p" ] && echo "$BASE$p"; }

if [ "$PHASE" = "2" ]; then
  chk "после блокировки сессия сразу недействительна" "$(loc -b /tmp/jar_block $BASE/dashboard)" "$BASE/login"
  echo; [ $FAILED -eq 0 ] && echo "Фаза 2 пройдена" || echo "Не пройдено: $FAILED"; exit $FAILED
fi

chk "без сессии /dashboard → редирект на /login" "$(loc $BASE/dashboard)" "$BASE/login"
chk "без сессии API → 401" "$(code $BASE/api/auth/change-password -X POST -H "Origin: $BASE")" "401"
has "страница входа на русском" "$(curl -s $BASE/login)" "Вход в систему"
has "страница входа на узбекском (cookie)" "$(curl -s -H 'Cookie: ks_locale=uz' $BASE/login)" "Tizimga kirish"
chk "вход без Origin → 403 (CSRF)" "$(code -X POST $BASE/api/auth/login -H 'Content-Type: application/json' -d '{"login":"admin","password":"x"}')" "403"
chk "чужой Origin → 403" "$(code -X POST $BASE/api/auth/login -H 'Origin: https://evil.example' -H 'Content-Type: application/json' -d '{"login":"admin","password":"x"}')" "403"
chk "кривой JSON → 400" "$(code -X POST $BASE/api/auth/login -H "Origin: $BASE" -H 'Content-Type: application/json' -d 'nope')" "400"
has "неверный пароль → invalid" "$(post /api/auth/login '{"login":"admin","password":"wrong"}')" '"code":"invalid"'

rm -f $J; R=$(post /api/auth/login '{"login":"admin","password":"Test-pass-123456"}' -c $J -D /tmp/hdr)
has "Super Admin вход → /admin" "$R" '"redirectTo":"/admin"'
has "cookie сессии HttpOnly" "$(grep -i set-cookie /tmp/hdr)" "HttpOnly"
has "cookie SameSite=Lax" "$(grep -i set-cookie /tmp/hdr)" "samesite=lax"
has "страница /admin доступна" "$(curl -s -b $J $BASE/admin)" "Super Admin"
chk "Super Admin на /dashboard → /admin" "$(loc -b $J $BASE/dashboard)" "$BASE/admin"
chk "/login при активной сессии → /admin" "$(loc -b $J $BASE/login)" "$BASE/admin"
post /api/auth/logout '{}' -b $J -c $J >/dev/null
chk "после выхода /admin → /login" "$(loc -b $J $BASE/admin)" "$BASE/login"

rm -f $J; R=$(post /api/auth/login '{"login":"demo.owner","password":"Demo-owner-12345"}' -c $J)
has "владелец вход → /dashboard" "$R" '"redirectTo":"/dashboard"'
chk "владелец на /admin → /dashboard" "$(loc -b $J $BASE/admin)" "$BASE/dashboard"
has "язык сохраняется в профиле (uz)" "$(post /api/auth/locale '{"locale":"uz"}' -b $J -c $J)" '"ok":true'
has "интерфейс на узбекском после смены" "$(curl -s -b $J $BASE/dashboard)" "Bosh sahifa"
post /api/auth/locale '{"locale":"ru"}' -b $J -c $J >/dev/null

# Принудительная смена пароля
rm -f $J; R=$(post /api/auth/login '{"login":"staff1","password":"Temp-pass-111"}' -c $J)
has "staff1 → /change-password" "$R" '"redirectTo":"/change-password"'
chk "staff1 на /dashboard → /change-password" "$(loc -b $J $BASE/dashboard)" "$BASE/change-password"
cp $J /tmp/jar_old
has "слабый пароль отклонён" "$(post /api/auth/change-password '{"currentPassword":"Temp-pass-111","newPassword":"abcdefgh"}' -b $J)" '"code":"password_weak"'
has "неверный текущий пароль" "$(post /api/auth/change-password '{"currentPassword":"nope","newPassword":"Brand-new-pass-9"}' -b $J)" '"code":"wrong_current"'
has "тот же пароль отклонён" "$(post /api/auth/change-password '{"currentPassword":"Temp-pass-111","newPassword":"Temp-pass-111"}' -b $J)" '"code":"password_same"'
R=$(post /api/auth/change-password '{"currentPassword":"Temp-pass-111","newPassword":"Brand-new-pass-9"}' -b $J -c $J)
has "пароль изменён → /dashboard" "$R" '"redirectTo":"/dashboard"'
chk "новая сессия работает" "$(code -b $J $BASE/dashboard)" "200"
chk "старая сессия аннулирована" "$(loc -b /tmp/jar_old $BASE/dashboard)" "$BASE/login"
has "старый пароль больше не работает" "$(post /api/auth/login '{"login":"staff1","password":"Temp-pass-111"}')" '"code":"invalid"'
has "новый пароль работает" "$(post /api/auth/login '{"login":"staff1","password":"Brand-new-pass-9"}')" '"ok":true'

# ── Super Admin: магазины и пользователи ──
rm -f $J /tmp/jar_adm; post /api/auth/login '{"login":"admin","password":"Test-pass-123456"}' -c /tmp/jar_adm >/dev/null
for p in /admin /admin/shops /admin/users /profile; do chk "страница $p доступна админу" "$(code -b /tmp/jar_adm $BASE$p)" "200"; done
has "обзор на русском" "$(curl -s -b /tmp/jar_adm $BASE/admin)" "Обзор бизнеса"
has "список магазинов содержит демо" "$(curl -s -b /tmp/jar_adm $BASE/admin/shops)" "Demo Kids"
has "поиск работает" "$(curl -s -b /tmp/jar_adm "$BASE/admin/shops?q=demo")" "Demo Kids"
has "поиск: ничего не найдено" "$(curl -s -b /tmp/jar_adm "$BASE/admin/shops?q=zzzzzz")" "Ничего не найдено"
has "несуществующий магазин → страница «не найдено»" "$(curl -s -b /tmp/jar_adm $BASE/admin/shops/nope)" "Страница не найдена"

chk "создание магазина без входа → 401" "$(code -X POST $BASE/api/admin/shops -H "Origin: $BASE" -H 'Content-Type: application/json' -d '{}')" "401"
chk "создание магазина без Origin → 403" "$(code -X POST $BASE/api/admin/shops -b /tmp/jar_adm -H 'Content-Type: application/json' -d '{}')" "403"
has "валидация: короткое имя" "$(post /api/admin/shops '{"name":"A","owner":{"fullName":"Али Валиев","login":"ali.valiev"}}' -b /tmp/jar_adm)" '"code":"validation"'
has "валидация: плохой логин" "$(post /api/admin/shops '{"name":"Мир детей","owner":{"fullName":"Али Валиев","login":"Али!"}}' -b /tmp/jar_adm)" '"code":"login_invalid"'
has "валидация: слабый пароль владельца" "$(post /api/admin/shops '{"name":"Мир детей","owner":{"fullName":"Али Валиев","login":"ali.valiev","password":"abcdefgh"}}' -b /tmp/jar_adm)" '"code":"password_weak"'
R=$(post /api/admin/shops '{"name":"Мир детей","address":"Ташкент","phone":"+998901112233","owner":{"fullName":"Али Валиев","login":"Ali.Valiev"}}' -b /tmp/jar_adm)
has "магазин создан" "$R" '"ok":true'
SHOP=$(echo "$R" | sed -E 's/.*"shopId":"([^"]+)".*/\1/'); OWNPW=$(echo "$R" | sed -E 's/.*"tempPassword":"([^"]+)".*/\1/')
chk "временный пароль: 10 символов" "${#OWNPW}" "10"
has "дубль логина отклонён" "$(post /api/admin/shops '{"name":"Другой","owner":{"fullName":"Али","login":"ali.valiev"}}' -b /tmp/jar_adm)" '"code":"login_taken"'
has "карточка магазина открывается" "$(curl -s -b /tmp/jar_adm $BASE/admin/shops/$SHOP)" "Мир детей"
has "в карточке: владелец и роль" "$(curl -s -b /tmp/jar_adm $BASE/admin/shops/$SHOP)" "Али Валиев"

# Новый владелец: первый вход → смена пароля → изоляция
rm -f /tmp/jar_own; R=$(post /api/auth/login "{\"login\":\"ali.valiev\",\"password\":\"$OWNPW\"}" -c /tmp/jar_own)
has "владелец входит, нужна смена пароля" "$R" '"redirectTo":"/change-password"'
has "смена пароля владельца" "$(post /api/auth/change-password "{\"currentPassword\":\"$OWNPW\",\"newPassword\":\"Owner-new-pass-1\"}" -b /tmp/jar_own -c /tmp/jar_own)" '"redirectTo":"/dashboard"'
has "главная магазина показывает название" "$(curl -s -b /tmp/jar_own $BASE/dashboard)" "Мир детей"
has "главная владельца: статистика" "$(curl -s -b /tmp/jar_own $BASE/dashboard)" "Выручка сегодня"
chk "владелец: /admin/shops → редирект на /dashboard" "$(loc -b /tmp/jar_own $BASE/admin/shops)" "$BASE/dashboard"
chk "владелец: API админа → 403" "$(code -X POST $BASE/api/admin/shops -b /tmp/jar_own -H "Origin: $BASE" -H 'Content-Type: application/json' -d '{"name":"Хак","owner":{"fullName":"Хак Хак","login":"hacker1"}}')" "403"
chk "владелец: блокировка магазина через API → 403" "$(code -X POST $BASE/api/admin/shops/$SHOP/status -b /tmp/jar_own -H "Origin: $BASE" -H 'Content-Type: application/json' -d '{"status":"BLOCKED"}')" "403"
has "владелец: на /admin/shops нет данных админки" "$(curl -s -b /tmp/jar_own $BASE/admin/shops | grep -c 'Demo Kids')" "0"
has "владелец не видит чужие магазины на главной" "$(curl -s -b /tmp/jar_own $BASE/dashboard | grep -c 'Demo Kids')" "0"

# Блокировка магазина немедленно закрывает доступ владельцу
has "админ блокирует магазин" "$(post /api/admin/shops/$SHOP/status '{"status":"BLOCKED"}' -b /tmp/jar_adm)" '"ok":true'
chk "владелец: сессия сразу недействительна" "$(loc -b /tmp/jar_own $BASE/dashboard)" "$BASE/login"
has "вход владельца заблокированного магазина запрещён" "$(post /api/auth/login '{"login":"ali.valiev","password":"Owner-new-pass-1"}')" '"code":"no_access"'
has "админ активирует магазин" "$(post /api/admin/shops/$SHOP/status '{"status":"ACTIVE"}' -b /tmp/jar_adm)" '"ok":true'
has "вход после активации работает" "$(post /api/auth/login '{"login":"ali.valiev","password":"Owner-new-pass-1"}' -c /tmp/jar_own)" '"ok":true'
has "редактирование магазина" "$(curl -s -X PATCH $BASE/api/admin/shops/$SHOP -b /tmp/jar_adm -H "Origin: $BASE" -H 'Content-Type: application/json' -d '{"name":"Мир детей 2","address":"","phone":"","lowStockThreshold":5}')" '"ok":true'
has "новое название видно в списке" "$(curl -s -b /tmp/jar_adm $BASE/admin/shops)" "Мир детей 2"

# Сброс пароля и блокировка пользователя
UID1=$(curl -s -b /tmp/jar_adm "$BASE/admin/users?q=ali.valiev" | grep -oE 'userId[^a-z0-9]{1,6}[a-z0-9]{20,}' | head -1 | grep -oE '[a-z0-9]{20,}$')
chk "id владельца найден" "${#UID1}" "25"
chk "сброс пароля: несуществующий пользователь → 404" "$(code -X POST $BASE/api/admin/users/nope/reset-password -b /tmp/jar_adm -H "Origin: $BASE")" "404"
R=$(post /api/admin/users/$UID1/reset-password '{}' -b /tmp/jar_adm); has "пароль сброшен" "$R" '"ok":true'
NEWPW=$(echo "$R" | sed -E 's/.*"tempPassword":"([^"]+)".*/\1/')
chk "сессия владельца аннулирована сбросом" "$(loc -b /tmp/jar_own $BASE/dashboard)" "$BASE/login"
has "старый пароль не работает" "$(post /api/auth/login '{"login":"ali.valiev","password":"Owner-new-pass-1"}')" '"code":"invalid"'
has "временный пароль требует смены" "$(post /api/auth/login "{\"login\":\"ali.valiev\",\"password\":\"$NEWPW\"}")" '"redirectTo":"/change-password"'
has "блокировка пользователя" "$(post /api/admin/users/$UID1/status '{"status":"BLOCKED"}' -b /tmp/jar_adm)" '"ok":true'
has "заблокированный не входит" "$(post /api/auth/login "{\"login\":\"ali.valiev\",\"password\":\"$NEWPW\"}")" '"code":"blocked"'
has "разблокировка пользователя" "$(post /api/admin/users/$UID1/status '{"status":"ACTIVE"}' -b /tmp/jar_adm)" '"ok":true'
has "после разблокировки вход работает" "$(post /api/auth/login "{\"login\":\"ali.valiev\",\"password\":\"$NEWPW\"}")" '"ok":true'
has "страница пользователей показывает владельца" "$(curl -s -b /tmp/jar_adm $BASE/admin/users)" "Али Валиев"
has "узбекский интерфейс админки" "$(curl -s -b /tmp/jar_adm -H 'Cookie: ks_locale=uz' $BASE/admin/shops)" "Yangi do‘kon"
has "тёмная тема применяется" "$(curl -s -b /tmp/jar_adm -H 'Cookie: ks_theme=dark' $BASE/admin | head -c 600)" 'data-theme="dark"'

# ══ Сотрудники, роли и права (этап 4) ══
rq() { local d="$3"; [ -z "$d" ] && d='{}'; curl -s -m 30 -X "$1" "$BASE$2" -H "Origin: $BASE" -H "Content-Type: application/json" -d "$d" "${@:4}"; }
rm -f /tmp/jar_own; R=$(post /api/auth/login "{\"login\":\"ali.valiev\",\"password\":\"$NEWPW\"}" -c /tmp/jar_own)
has "владелец после сброса: смена пароля" "$R" '"redirectTo":"/change-password"'
post /api/auth/change-password "{\"currentPassword\":\"$NEWPW\",\"newPassword\":\"Owner-final-pass-1\"}" -b /tmp/jar_own -c /tmp/jar_own >/dev/null
PAGE=$(curl -s -b /tmp/jar_own $BASE/staff)
has "страница сотрудников: кнопка добавления" "$PAGE" "Добавить сотрудника"
has "вкладка ролей видна владельцу" "$PAGE" "Роли"
rid() { echo "$PAGE" | grep -oE "id[^a-z0-9]{1,6}[a-z0-9]{25}[^a-z0-9]{1,6}key[^a-z0-9]{1,6}$1" | head -1 | grep -oE '[a-z0-9]{25}'; }
R_SELLER=$(rid seller); R_ADMIN=$(rid admin); R_OWNER=$(rid owner)
chk "id ролей найдены" "${#R_SELLER}${#R_ADMIN}${#R_OWNER}" "252525"

# Создание сотрудника
R=$(rq POST /api/shops/$SHOP/staff "{\"fullName\":\"Продавец Один\",\"login\":\"Sell.One\",\"roleId\":\"$R_SELLER\"}" -b /tmp/jar_own); has "сотрудник создан" "$R" '"ok":true'
SELLPW=$(echo "$R" | sed -E 's/.*"tempPassword":"([^"]+)".*/\1/')
has "дубль логина сотрудника" "$(rq POST /api/shops/$SHOP/staff "{\"fullName\":\"Другой Один\",\"login\":\"sell.one\",\"roleId\":\"$R_SELLER\"}" -b /tmp/jar_own)" '"code":"login_taken"'
has "несуществующая роль" "$(rq POST /api/shops/$SHOP/staff '{"fullName":"Иван Иванов","login":"ivan.i","roleId":"nope"}' -b /tmp/jar_own)" '"code":"role_invalid"'
has "роль владельца выдать нельзя" "$(rq POST /api/shops/$SHOP/staff "{\"fullName\":\"Иван Иванов\",\"login\":\"ivan.i\",\"roleId\":\"$R_OWNER\"}" -b /tmp/jar_own)" '"code":"owner_protected"'
has "слабый пароль сотрудника" "$(rq POST /api/shops/$SHOP/staff "{\"fullName\":\"Иван Иванов\",\"login\":\"ivan.i\",\"roleId\":\"$R_SELLER\",\"password\":\"abcdefgh\"}" -b /tmp/jar_own)" '"code":"password_weak"'

# Продавец: ограниченный доступ
rm -f /tmp/jar_sel; R=$(post /api/auth/login "{\"login\":\"sell.one\",\"password\":\"$SELLPW\"}" -c /tmp/jar_sel)
has "продавец: сначала смена пароля" "$R" '"redirectTo":"/change-password"'
post /api/auth/change-password "{\"currentPassword\":\"$SELLPW\",\"newPassword\":\"Seller-own-pass-1\"}" -b /tmp/jar_sel -c /tmp/jar_sel >/dev/null
SD=$(curl -s -b /tmp/jar_sel $BASE/dashboard)
has "продавец видит выручку" "$SD" 'muted">Выручка сегодня<'
chk "продавец НЕ видит стоимость склада" "$(echo "$SD" | grep -c 'muted">Стоимость склада<')" "0"
chk "продавец НЕ видит чистую прибыль" "$(echo "$SD" | grep -c 'muted">Чистая прибыль')" "0"
has "у продавца нет пункта «Сотрудники» в меню" "$(echo "$SD" | grep -c 'href="/staff"')" "0"
chk "продавец: /staff недоступна" "$(loc -b /tmp/jar_sel $BASE/staff)" "$BASE/dashboard"
chk "продавец: API сотрудников → 403" "$(code -X POST $BASE/api/shops/$SHOP/staff -b /tmp/jar_sel -H "Origin: $BASE" -H 'Content-Type: application/json' -d '{}')" "403"
chk "продавец: API ролей → 403" "$(code -X POST $BASE/api/shops/$SHOP/roles -b /tmp/jar_sel -H "Origin: $BASE" -H 'Content-Type: application/json' -d '{}')" "403"

# Индивидуальные права действуют сразу, без повторного входа
PAGE=$(curl -s -b /tmp/jar_own $BASE/staff)
MEM_SELL=$(echo "$PAGE" | grep -oE 'id[^a-z0-9]{1,6}[a-z0-9]{25}[^a-z0-9]{1,6}fullName' | head -1 | grep -oE '[a-z0-9]{25}')
chk "id сотрудника найден" "${#MEM_SELL}" "25"
BASEP='"sales.create","sales.view","products.view","stock.view","customers.view","customers.manage"'
has "владелец выдаёт право видеть закупочную стоимость" "$(rq PATCH /api/shops/$SHOP/staff/$MEM_SELL "{\"permissions\":[$BASEP,\"products.view_cost\"]}" -b /tmp/jar_own)" '"ok":true'
chk "продавец сразу видит стоимость склада" "$(curl -s -b /tmp/jar_sel $BASE/dashboard | grep -c 'muted">Стоимость склада<')" "1"
has "в списке виден счётчик своих прав" "$(curl -s -b /tmp/jar_own $BASE/staff)" "Свои права: 1"
has "владелец отзывает право видеть продажи" "$(rq PATCH /api/shops/$SHOP/staff/$MEM_SELL '{"permissions":["sales.create","products.view","stock.view"]}' -b /tmp/jar_own)" '"ok":true'
chk "продавец больше не видит выручку" "$(curl -s -b /tmp/jar_sel $BASE/dashboard | grep -c 'muted">Выручка сегодня<')" "0"
has "неизвестное право отклонено" "$(rq PATCH /api/shops/$SHOP/staff/$MEM_SELL '{"permissions":["hack.everything"]}' -b /tmp/jar_own)" '"code":"validation"'
R_CASH=$(rid cashier)
has "та же роль без списка прав ничего не меняет" "$(rq PATCH /api/shops/$SHOP/staff/$MEM_SELL "{\"roleId\":\"$R_SELLER\"}" -b /tmp/jar_own)" '"ok":true'
chk "…отозванное право остаётся отозванным" "$(curl -s -b /tmp/jar_sel $BASE/dashboard | grep -c 'muted">Выручка сегодня<')" "0"
has "смена роли сбрасывает свои права" "$(rq PATCH /api/shops/$SHOP/staff/$MEM_SELL "{\"roleId\":\"$R_CASH\"}" -b /tmp/jar_own)" '"ok":true'
chk "выручка снова видна после смены роли" "$(curl -s -b /tmp/jar_sel $BASE/dashboard | grep -c 'muted">Выручка сегодня<')" "1"
has "возврат на роль продавца" "$(rq PATCH /api/shops/$SHOP/staff/$MEM_SELL "{\"roleId\":\"$R_SELLER\"}" -b /tmp/jar_own)" '"ok":true'

# Свои роли
has "создание роли" "$(rq POST /api/shops/$SHOP/roles '{"name":"Менеджер смены","permissions":["staff.view","staff.manage","sales.view"]}' -b /tmp/jar_own)" '"ok":true'
has "дубль названия роли" "$(rq POST /api/shops/$SHOP/roles '{"name":"Менеджер смены","permissions":["sales.view"]}' -b /tmp/jar_own)" '"code":"role_exists"'
has "название системной роли занято" "$(rq POST /api/shops/$SHOP/roles '{"name":"Продавец","permissions":["sales.view"]}' -b /tmp/jar_own)" '"code":"role_exists"'
has "системную роль менять нельзя" "$(rq PATCH /api/shops/$SHOP/roles/$R_SELLER '{"name":"Взлом","permissions":["sales.view"]}' -b /tmp/jar_own)" '"code":"role_system"'
has "системную роль удалить нельзя" "$(rq DELETE /api/shops/$SHOP/roles/$R_SELLER '' -b /tmp/jar_own)" '"code":"role_system"'
PAGE=$(curl -s -b /tmp/jar_own $BASE/staff); R_MGR=$(rid null); chk "id своей роли найден" "${#R_MGR}" "25"
R=$(rq POST /api/shops/$SHOP/staff "{\"fullName\":\"Менеджер Один\",\"login\":\"mgr.one\",\"roleId\":\"$R_MGR\"}" -b /tmp/jar_own); has "сотрудник с ролью менеджера создан" "$R" '"ok":true'
MGRPW=$(echo "$R" | sed -E 's/.*"tempPassword":"([^"]+)".*/\1/')
has "роль в использовании удалить нельзя" "$(rq DELETE /api/shops/$SHOP/roles/$R_MGR '' -b /tmp/jar_own)" '"code":"role_in_use"'

# Менеджер: защита от повышения прав
rm -f /tmp/jar_mgr; post /api/auth/login "{\"login\":\"mgr.one\",\"password\":\"$MGRPW\"}" -c /tmp/jar_mgr >/dev/null
post /api/auth/change-password "{\"currentPassword\":\"$MGRPW\",\"newPassword\":\"Manager-pass-1\"}" -b /tmp/jar_mgr -c /tmp/jar_mgr >/dev/null
MP=$(curl -s -b /tmp/jar_mgr $BASE/staff)
has "менеджер видит сотрудников и кнопку добавления" "$MP" "Добавить сотрудника"
has "менеджер не видит вкладку ролей" "$(echo "$MP" | grep -c 'tab=roles')" "0"
has "менеджер не может создать роль" "$(rq POST /api/shops/$SHOP/roles '{"name":"Моя","permissions":["sales.view"]}' -b /tmp/jar_mgr)" '"code":"forbidden"'
has "менеджер не может выдать роль выше своих прав" "$(rq POST /api/shops/$SHOP/staff "{\"fullName\":\"Хитрый Админ\",\"login\":\"sly.admin\",\"roleId\":\"$R_ADMIN\"}" -b /tmp/jar_mgr)" '"code":"cannot_escalate"'
has "менеджер не может выдать право, которого нет у него" "$(rq PATCH /api/shops/$SHOP/staff/$MEM_SELL "{\"permissions\":[$BASEP,\"products.view_cost\"]}" -b /tmp/jar_mgr)" '"code":"cannot_escalate"'
has "менеджер может ограничить права продавца" "$(rq PATCH /api/shops/$SHOP/staff/$MEM_SELL "{\"permissions\":[\"sales.create\",\"sales.view\",\"products.view\"]}" -b /tmp/jar_mgr)" '"ok":true'
has "менеджер не может добавить продавца: у него нет прав продавца" "$(rq POST /api/shops/$SHOP/staff "{\"fullName\":\"Продавец Два\",\"login\":\"sell.two\",\"roleId\":\"$R_SELLER\"}" -b /tmp/jar_mgr)" '"code":"cannot_escalate"'
# Владельца защищаем (id владельца берём со страницы Super Admin, где его можно редактировать)
rm -f /tmp/jar_adm; post /api/auth/login '{"login":"admin","password":"Test-pass-123456"}' -c /tmp/jar_adm >/dev/null
AP=$(curl -s -b /tmp/jar_adm $BASE/admin/shops/$SHOP)
MEM_OWN=$(echo "$AP" | grep -oE 'id[^a-z0-9]{1,6}[a-z0-9]{25}[^a-z0-9]{1,6}fullName' | head -1 | grep -oE '[a-z0-9]{25}')
chk "id владельца (membership) найден" "${#MEM_OWN}" "25"
has "менеджер не может менять владельца" "$(rq PATCH /api/shops/$SHOP/staff/$MEM_OWN "{\"roleId\":\"$R_SELLER\"}" -b /tmp/jar_mgr)" '"code":"owner_protected"'
has "менеджер не может сбросить пароль владельца" "$(rq POST /api/shops/$SHOP/staff/$MEM_OWN/reset-password '' -b /tmp/jar_mgr)" '"code":"owner_protected"'
has "менеджер не может заблокировать владельца" "$(rq POST /api/shops/$SHOP/staff/$MEM_OWN/active '{"active":false}' -b /tmp/jar_mgr)" '"code":"owner_protected"'

# Блокировка сотрудника в магазине действует сразу; разблокировка возвращает доступ
has "менеджер закрывает доступ продавцу" "$(rq POST /api/shops/$SHOP/staff/$MEM_SELL/active '{"active":false}' -b /tmp/jar_mgr)" '"ok":true'
chk "сессия продавца сразу недействительна" "$(loc -b /tmp/jar_sel $BASE/dashboard)" "$BASE/login"
has "вход заблокированного продавца запрещён" "$(post /api/auth/login '{"login":"sell.one","password":"Seller-own-pass-1"}')" '"code":"no_access"'
has "менеджер возвращает доступ" "$(rq POST /api/shops/$SHOP/staff/$MEM_SELL/active '{"active":true}' -b /tmp/jar_mgr)" '"ok":true'
has "вход продавца снова работает" "$(post /api/auth/login '{"login":"sell.one","password":"Seller-own-pass-1"}')" '"ok":true'
# Сброс пароля сотрудника
R=$(rq POST /api/shops/$SHOP/staff/$MEM_SELL/reset-password '' -b /tmp/jar_own); has "владелец сбрасывает пароль продавцу" "$R" '"ok":true'
has "старый пароль продавца не работает" "$(post /api/auth/login '{"login":"sell.one","password":"Seller-own-pass-1"}')" '"code":"invalid"'

# Изоляция магазинов: владелец одного магазина не может управлять другим
DEMO=$(curl -s -b /tmp/jar_adm $BASE/admin/shops | grep -oE '/admin/shops/[a-z0-9]{25}' | sort -u | grep -v "$SHOP" | head -1 | grep -oE '[a-z0-9]{25}')
chk "id демо-магазина найден" "${#DEMO}" "25"
chk "чужой магазин: добавить сотрудника → 403" "$(code -X POST $BASE/api/shops/$DEMO/staff -b /tmp/jar_own -H "Origin: $BASE" -H 'Content-Type: application/json' -d "{\"fullName\":\"Чужой Тест\",\"login\":\"alien.one\",\"roleId\":\"$R_SELLER\"}")" "403"
chk "чужой магазин: создать роль → 403" "$(code -X POST $BASE/api/shops/$DEMO/roles -b /tmp/jar_own -H "Origin: $BASE" -H 'Content-Type: application/json' -d '{"name":"Тест","permissions":["sales.view"]}')" "403"
chk "чужой магазин: изменить сотрудника → 403" "$(code -X PATCH $BASE/api/shops/$DEMO/staff/$MEM_SELL -b /tmp/jar_own -H "Origin: $BASE" -H 'Content-Type: application/json' -d '{"permissions":[]}')" "403"
chk "чужой магазин: нет доступа без входа → 401" "$(code -X POST $BASE/api/shops/$DEMO/staff -H "Origin: $BASE" -H 'Content-Type: application/json' -d '{}')" "401"
has "сотрудник чужого магазина не создан" "$(curl -s -b /tmp/jar_adm "$BASE/admin/users?q=alien" | grep -c 'alien.one')" "0"
# Подмена: роль из другого магазина нельзя назначить
R_OTHER=$(curl -s -b /tmp/jar_adm $BASE/admin/shops/$DEMO | grep -oE "id[^a-z0-9]{1,6}[a-z0-9]{25}[^a-z0-9]{1,6}key[^a-z0-9]{1,6}seller" | head -1 | grep -oE '[a-z0-9]{25}')
has "роль другого магазина назначить нельзя" "$(rq POST /api/shops/$SHOP/staff "{\"fullName\":\"Подмена Ролей\",\"login\":\"swap.role\",\"roleId\":\"$R_OTHER\"}" -b /tmp/jar_own)" '"code":"role_invalid"'

# Super Admin управляет командой любого магазина
has "Super Admin: вкладка ролей" "$(curl -s -b /tmp/jar_adm "$BASE/admin/shops/$SHOP?tab=roles")" "Новая роль"
has "Super Admin добавляет сотрудника" "$(rq POST /api/shops/$SHOP/staff "{\"fullName\":\"Кассир Один\",\"login\":\"cash.one\",\"roleId\":\"$(echo "$PAGE" | grep -oE "id[^a-z0-9]{1,6}[a-z0-9]{25}[^a-z0-9]{1,6}key[^a-z0-9]{1,6}cashier" | head -1 | grep -oE '[a-z0-9]{25}')\"}" -b /tmp/jar_adm)" '"ok":true'
has "Super Admin сбрасывает пароль владельца" "$(rq POST /api/shops/$SHOP/staff/$MEM_OWN/reset-password '' -b /tmp/jar_adm)" '"ok":true'
has "Super Admin: роль владельца менять нельзя и ему" "$(rq PATCH /api/shops/$SHOP/staff/$MEM_OWN "{\"roleId\":\"$R_SELLER\"}" -b /tmp/jar_adm)" '"code":"owner_protected"'
has "узбекский: права доступа" "$(curl -s -b /tmp/jar_own -H 'Cookie: ks_locale=uz' $BASE/staff | grep -c 'Xodim qo')" "1"

# ══ Каталог: товары, размеры, цвета, фото (этап 5) ══
enc() { python3 -c "import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1]))" "$1"; }
pj() { python3 -c "import sys,json; d=json.load(sys.stdin); print($1)"; }
gq() { curl -s -m 30 "$BASE$1" "${@:2}"; }
onboard() { post /api/auth/login "{\"login\":\"$1\",\"password\":\"$3\"}" -c $2 >/dev/null; post /api/auth/change-password "{\"currentPassword\":\"$3\",\"newPassword\":\"$4\"}" -b $2 -c $2 >/dev/null; }
rm -f /tmp/jar_dem; post /api/auth/login '{"login":"demo.owner","password":"Demo-owner-12345"}' -c /tmp/jar_dem >/dev/null
REFS=$(gq /api/shops/$DEMO/catalog/refs -b /tmp/jar_dem)
chk "справочники: 21 категория, 53 размера, 14 цветов" "$(echo "$REFS" | pj "(len(d['categories']),len(d['sizes']),len(d['colors']))")" "(21, 53, 14)"
CAT=$(echo "$REFS" | pj "[c['id'] for c in d['categories'] if c['name']=='Футболки'][0]")
SZ() { echo "$REFS" | pj "[s['id'] for s in d['sizes'] if s['label']=='$1'][0]"; }
CL() { echo "$REFS" | pj "[c['id'] for c in d['colors'] if c['name']=='$1'][0]"; }
S92=$(SZ 92); S98=$(SZ 98); S104=$(SZ 104); WHITE=$(CL Белый); BLACK=$(CL Черный)
V() { echo "{\"sizeId\":\"$1\",\"colorId\":\"$2\",\"salePrice\":$3,\"quantity\":$4,\"unitCost\":$5}"; }
mkp() { echo "{\"name\":\"$1\",\"categoryId\":\"$CAT\",$2\"gender\":\"UNISEX\",\"variants\":[$3]}"; }

R=$(rq POST /api/shops/$DEMO/products "$(mkp 'Детская футболка' '"sku":"TS-001","brand":"Mini",' "$(V $S92 $WHITE 100000 10 60000),$(V $S98 $WHITE 100000 15 60000),$(V $S104 $BLACK 110000 20 65000)")" -b /tmp/jar_dem)
has "товар с тремя вариантами создан" "$R" '"ok":true'; PID=$(echo "$R" | pj "d['productId']")
P=$(gq /api/shops/$DEMO/products/$PID -b /tmp/jar_dem)
chk "остатки по вариантам: 10, 15, 20" "$(echo "$P" | pj "sorted(v['quantity'] for v in d['product']['variants'])")" "[10, 15, 20]"
chk "закупка по вариантам сохранена (владелец видит)" "$(echo "$P" | pj "sorted(v['avgCost'] for v in d['product']['variants'])")" "[60000, 60000, 65000]"
has "повтор артикула" "$(rq POST /api/shops/$DEMO/products "$(mkp 'Дубль' '"sku":"TS-001",' "$(V $S92 $WHITE 1000 0 0)")" -b /tmp/jar_dem)" '"code":"sku_taken"'
R=$(rq POST /api/shops/$DEMO/products "$(mkp 'Без артикула' '' "$(V $S92 $BLACK 50000 0 0)")" -b /tmp/jar_dem)
has "артикул создаётся автоматически" "$R" '"sku":"KS-'
has "одинаковые цвет+размер в запросе отклонены" "$(rq POST /api/shops/$DEMO/products "$(mkp 'Дубль вариантов' '' "$(V $S92 $WHITE 1000 1 1),$(V $S92 $WHITE 2000 2 2)")" -b /tmp/jar_dem)" '"code":"validation"'
has "отрицательное количество отклонено" "$(rq POST /api/shops/$DEMO/products "$(mkp 'Минус' '' "$(V $S92 $WHITE 1000 -5 1)")" -b /tmp/jar_dem)" '"code":"validation"'
has "дробная цена отклонена" "$(rq POST /api/shops/$DEMO/products "$(mkp 'Дробь' '' "$(V $S92 $WHITE 99.5 1 1)")" -b /tmp/jar_dem)" '"code":"validation"'
SREFS=$(gq /api/shops/$SHOP/catalog/refs -b /tmp/jar_adm); FOREIGN_SIZE=$(echo "$SREFS" | pj "d['sizes'][0]['id']")
has "размер чужого магазина отклонён" "$(rq POST /api/shops/$DEMO/products "$(mkp 'Чужой размер' '' "$(V $FOREIGN_SIZE $WHITE 1000 0 0)")" -b /tmp/jar_dem)" '"code":"size_invalid"'
has "внешняя ссылка на фото отклонена" "$(rq POST /api/shops/$DEMO/products "$(mkp 'Фото' '"photoUrl":"https://evil.example/x.png",' "$(V $S92 $WHITE 1000 0 0)")" -b /tmp/jar_dem)" '"code":"photo_invalid"'

# Список и поиск
LST=$(gq /products -b /tmp/jar_dem)
has "список товаров: карточка товара" "$LST" 'font-bold">Детская футболка<'
chk "поиск по названию" "$(gq "/products?q=$(enc футболка)" -b /tmp/jar_dem | grep -c 'font-bold">Детская футболка<')" "1"
chk "поиск по артикулу" "$(gq '/products?q=ts-001' -b /tmp/jar_dem | grep -c 'font-bold">Детская футболка<')" "1"
chk "поиск по бренду" "$(gq '/products?q=mini' -b /tmp/jar_dem | grep -c 'font-bold">Детская футболка<')" "1"
has "поиск: ничего не найдено" "$(gq '/products?q=zzzzzz' -b /tmp/jar_dem)" "Ничего не найдено"
chk "фильтр по категории" "$(gq "/products?category=$CAT" -b /tmp/jar_dem | grep -c 'font-bold">Детская футболка<')" "1"
chk "фильтр по полу: мальчики → пусто" "$(gq '/products?gender=BOY' -b /tmp/jar_dem | grep -c 'font-bold">Детская футболка<')" "0"
has "карточка товара: закупка видна владельцу" "$(gq /products/$PID -b /tmp/jar_dem)" 'text-muted">Закупка (ср.)'
has "страница создания товара" "$(gq /products/new -b /tmp/jar_dem)" "Новый товар"

# Варианты
has "новый вариант добавлен" "$(rq POST /api/shops/$DEMO/products/$PID/variants "{\"variants\":[$(V $S104 $WHITE 105000 5 61000)]}" -b /tmp/jar_dem)" '"ok":true'
has "повтор варианта отклонён" "$(rq POST /api/shops/$DEMO/products/$PID/variants "{\"variants\":[$(V $S104 $WHITE 1 1 1)]}" -b /tmp/jar_dem)" '"code":"variant_exists"'
P=$(gq /api/shops/$DEMO/products/$PID -b /tmp/jar_dem); VID=$(echo "$P" | pj "[v['id'] for v in d['product']['variants'] if v['quantity']==5][0]")
has "цена варианта изменена" "$(rq PATCH /api/shops/$DEMO/products/$PID/variants/$VID '{"salePrice":120000,"lowStockAt":6}' -b /tmp/jar_dem)" '"ok":true'
chk "новая цена сохранена" "$(gq /api/shops/$DEMO/products/$PID -b /tmp/jar_dem | pj "[v['salePrice'] for v in d['product']['variants'] if v['id']=='$VID'][0]")" "120000"
has "вариант с остатком удалить нельзя" "$(rq DELETE /api/shops/$DEMO/products/$PID/variants/$VID '' -b /tmp/jar_dem)" '"code":"variant_has_stock"'
has "вариант без остатка добавлен" "$(rq POST /api/shops/$DEMO/products/$PID/variants "{\"variants\":[$(V $S98 $BLACK 99000 0 0)]}" -b /tmp/jar_dem)" '"ok":true'
VZ=$(gq /api/shops/$DEMO/products/$PID -b /tmp/jar_dem | pj "[v['id'] for v in d['product']['variants'] if v['quantity']==0][0]")
has "вариант без остатка удалён" "$(rq DELETE /api/shops/$DEMO/products/$PID/variants/$VZ '' -b /tmp/jar_dem)" '"ok":true'
has "удалённый вариант можно вернуть с остатком" "$(rq POST /api/shops/$DEMO/products/$PID/variants "{\"variants\":[$(V $S98 $BLACK 99000 3 62000)]}" -b /tmp/jar_dem)" '"ok":true'
chk "возвращённый вариант: остаток 3" "$(gq /api/shops/$DEMO/products/$PID -b /tmp/jar_dem | pj "[v['quantity'] for v in d['product']['variants'] if v['colorId']=='$BLACK' and v['sizeId']=='$S98'][0]")" "3"
has "товар с остатком удалить нельзя" "$(rq DELETE /api/shops/$DEMO/products/$PID '' -b /tmp/jar_dem)" '"code":"product_has_stock"'
R=$(rq POST /api/shops/$DEMO/products "$(mkp 'Пустой товар' '"sku":"TS-ZERO",' "$(V $S92 $WHITE 1000 0 0)")" -b /tmp/jar_dem); PZ=$(echo "$R" | pj "d['productId']")
has "товар без остатка удалён" "$(rq DELETE /api/shops/$DEMO/products/$PZ '' -b /tmp/jar_dem)" '"ok":true'
chk "удалённый товар недоступен" "$(code -b /tmp/jar_dem "$BASE/api/shops/$DEMO/products/$PZ")" "404"
chk "удалённого нет в списке" "$(gq "/products?q=$(enc Пустой)" -b /tmp/jar_dem | grep -c 'font-bold">Пустой товар<')" "0"
has "артикул удалённого товара можно использовать снова" "$(rq POST /api/shops/$DEMO/products "$(mkp 'Новый пустой' '"sku":"TS-ZERO",' "$(V $S92 $WHITE 1000 0 0)")" -b /tmp/jar_dem)" '"ok":true'

# Права: закупка скрыта, удаление запрещено
PAGE=$(gq /staff -b /tmp/jar_dem)
has "роль «Товаровед» без права видеть закупку" "$(rq POST /api/shops/$DEMO/roles '{"name":"Товаровед","permissions":["products.view","products.create","products.edit"]}' -b /tmp/jar_dem)" '"ok":true'
PAGE=$(gq /staff -b /tmp/jar_dem); R_TOV=$(rid null); R_DSELL=$(rid seller)
R=$(rq POST /api/shops/$DEMO/staff "{\"fullName\":\"Товаровед Один\",\"login\":\"tov.one\",\"roleId\":\"$R_TOV\"}" -b /tmp/jar_dem); onboard tov.one /tmp/jar_tov "$(echo "$R" | pj "d['tempPassword']")" "Tovar-pass-1"
R=$(rq POST /api/shops/$DEMO/staff "{\"fullName\":\"Продавец Демо\",\"login\":\"dem.seller\",\"roleId\":\"$R_DSELL\"}" -b /tmp/jar_dem); onboard dem.seller /tmp/jar_ds "$(echo "$R" | pj "d['tempPassword']")" "Dseller-pass-1"
R=$(rq POST /api/shops/$DEMO/products "$(mkp 'Товар без закупки' '"sku":"TS-NOCOST",' "$(V $S92 $WHITE 70000 10 50000)")" -b /tmp/jar_tov); has "товаровед создаёт товар" "$R" '"ok":true'
PT=$(echo "$R" | pj "d['productId']")
chk "без права на закупку остаток не создаётся (0)" "$(gq /api/shops/$DEMO/products/$PT -b /tmp/jar_dem | pj "[v['quantity'] for v in d['product']['variants']][0]")" "0"
chk "товаровед: API не отдаёт закупку" "$(gq /api/shops/$DEMO/products/$PID -b /tmp/jar_tov | pj "any('avgCost' in v for v in d['product']['variants'])")" "False"
chk "товаровед: на странице нет закупки" "$(gq /products/$PID -b /tmp/jar_tov | grep -c 'text-muted">Закупка (ср.)')" "0"
chk "товаровед: в странице нет закупочных сумм" "$(gq /products/$PID -b /tmp/jar_tov | grep -cE '60000|65000|62000')" "0"
chk "товаровед не может удалить товар → 403" "$(code -X DELETE $BASE/api/shops/$DEMO/products/$PT -b /tmp/jar_tov -H "Origin: $BASE")" "403"
chk "товаровед не может удалить вариант → 403" "$(code -X DELETE $BASE/api/shops/$DEMO/products/$PID/variants/$VID -b /tmp/jar_tov -H "Origin: $BASE")" "403"
chk "продавец видит список товаров" "$(code -b /tmp/jar_ds $BASE/products)" "200"
chk "продавец: страница создания закрыта" "$(loc -b /tmp/jar_ds $BASE/products/new)" "$BASE/dashboard"
chk "продавец: создать товар → 403" "$(code -X POST $BASE/api/shops/$DEMO/products -b /tmp/jar_ds -H "Origin: $BASE" -H 'Content-Type: application/json' -d '{}')" "403"
chk "продавец: справочники закрыты" "$(loc -b /tmp/jar_ds $BASE/settings/catalog)" "$BASE/dashboard"
chk "продавец: закупка не видна" "$(gq /products/$PID -b /tmp/jar_ds | grep -c 'text-muted">Закупка (ср.)')" "0"
chk "продавец: закупочных сумм в странице нет" "$(gq /products/$PID -b /tmp/jar_ds | grep -c '60000')" "0"
chk "продавец: кнопок изменения нет" "$(gq /products/$PID -b /tmp/jar_ds | grep -c '/svg>Удалить<')" "0"
chk "владелец: кнопка удаления есть" "$(gq /products/$PID -b /tmp/jar_dem | grep -c '/svg>Удалить<')" "1"

# Изоляция магазинов
PS=$(rq POST /api/shops/$SHOP/products "$(echo "{\"name\":\"Товар чужого магазина\",\"categoryId\":\"$(echo "$SREFS" | pj "d['categories'][0]['id']")\",\"gender\":\"GIRL\",\"variants\":[{\"sizeId\":\"$FOREIGN_SIZE\",\"colorId\":\"$(echo "$SREFS" | pj "d['colors'][0]['id']")\",\"salePrice\":5000,\"quantity\":1,\"unitCost\":1000}]}")" -b /tmp/jar_adm); PIDS=$(echo "$PS" | pj "d['productId']")
has "Super Admin создаёт товар в магазине" "$PS" '"ok":true'
chk "владелец другого магазина: чужой товар → 404" "$(code -b /tmp/jar_dem "$BASE/api/shops/$DEMO/products/$PIDS")" "404"
chk "…изменить чужой товар → 404" "$(code -X PATCH $BASE/api/shops/$DEMO/products/$PIDS -b /tmp/jar_dem -H "Origin: $BASE" -H 'Content-Type: application/json' -d '{"name":"Взлом"}')" "404"
chk "…удалить чужой товар → 404" "$(code -X DELETE $BASE/api/shops/$DEMO/products/$PIDS -b /tmp/jar_dem -H "Origin: $BASE")" "404"
chk "…чужой магазин по URL → 403" "$(code -b /tmp/jar_dem "$BASE/api/shops/$SHOP/products/$PIDS")" "403"
chk "…чужие справочники → 403" "$(code -b /tmp/jar_dem "$BASE/api/shops/$SHOP/catalog/refs")" "403"
has "…страница чужого товара: не найдено" "$(gq /products/$PIDS -b /tmp/jar_dem)" "Страница не найдена"
chk "…в списке нет чужих товаров" "$(gq /products -b /tmp/jar_dem | grep -c 'Товар чужого магазина')" "0"
chk "…менеджер другого магазина: API → 403" "$(code -b /tmp/jar_mgr "$BASE/api/shops/$DEMO/products/$PID")" "403"

# Справочники
has "категория создана" "$(rq POST /api/shops/$DEMO/catalog/categories '{"name":"Тестовая","nameUz":"Sinov"}' -b /tmp/jar_dem)" '"ok":true'
has "дубль категории" "$(rq POST /api/shops/$DEMO/catalog/categories '{"name":"Тестовая"}' -b /tmp/jar_dem)" '"code":"category_exists"'
REFS=$(gq /api/shops/$DEMO/catalog/refs -b /tmp/jar_dem); TC=$(echo "$REFS" | pj "[c['id'] for c in d['categories'] if c['name']=='Тестовая'][0]")
has "категория переименована" "$(curl -s -X PATCH $BASE/api/shops/$DEMO/catalog/categories/$TC -b /tmp/jar_dem -H "Origin: $BASE" -H 'Content-Type: application/json' -d '{"name":"Тестовая 2","nameUz":"Sinov 2"}')" '"ok":true'
has "категория удалена" "$(rq DELETE /api/shops/$DEMO/catalog/categories/$TC '' -b /tmp/jar_dem)" '"ok":true'
has "имя удалённой категории можно использовать снова" "$(rq POST /api/shops/$DEMO/catalog/categories '{"name":"Тестовая 2"}' -b /tmp/jar_dem)" '"ok":true'
has "категорию с товарами удалить нельзя" "$(rq DELETE /api/shops/$DEMO/catalog/categories/$CAT '' -b /tmp/jar_dem)" '"code":"category_in_use"'
has "свой размер создан" "$(rq POST /api/shops/$DEMO/catalog/sizes '{"sizeGroup":"CUSTOM","label":"Универсальный","labelUz":"Universal"}' -b /tmp/jar_dem)" '"ok":true'
has "дубль размера" "$(rq POST /api/shops/$DEMO/catalog/sizes '{"sizeGroup":"CUSTOM","label":"Универсальный"}' -b /tmp/jar_dem)" '"code":"size_exists"'
has "размер с товарами удалить нельзя" "$(rq DELETE /api/shops/$DEMO/catalog/sizes/$S92 '' -b /tmp/jar_dem)" '"code":"size_in_use"'
has "цвет создан" "$(rq POST /api/shops/$DEMO/catalog/colors '{"name":"Мятный","nameUz":"Yalpiz","hex":"#98FF98"}' -b /tmp/jar_dem)" '"ok":true'
has "плохой цвет отклонён" "$(rq POST /api/shops/$DEMO/catalog/colors '{"name":"Плохой","hex":"red"}' -b /tmp/jar_dem)" '"code":"validation"'
has "цвет с товарами удалить нельзя" "$(rq DELETE /api/shops/$DEMO/catalog/colors/$WHITE '' -b /tmp/jar_dem)" '"code":"color_in_use"'
chk "неизвестный справочник → 404" "$(code -X POST $BASE/api/shops/$DEMO/catalog/hackers -b /tmp/jar_dem -H "Origin: $BASE" -H 'Content-Type: application/json' -d '{}')" "404"
chk "продавец: изменить справочник → 403" "$(code -X POST $BASE/api/shops/$DEMO/catalog/categories -b /tmp/jar_ds -H "Origin: $BASE" -H 'Content-Type: application/json' -d '{"name":"Взлом"}')" "403"
has "страница справочников" "$(gq /settings/catalog -b /tmp/jar_dem)" "Справочники товаров"
has "страница размеров" "$(gq '/settings/catalog?tab=sizes' -b /tmp/jar_dem)" "Универсальный"

# Фото
python3 -c "import base64;open('/tmp/t.png','wb').write(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='))"
echo "not an image" > /tmp/fake.png; head -c 4300000 /dev/zero > /tmp/big.png
up() { curl -s -m 60 -X POST "$BASE/api/shops/$1/photos" -H "Origin: $BASE" -F "file=@$2;type=image/png" "${@:3}"; }
R=$(up $DEMO /tmp/t.png -b /tmp/jar_dem); has "фото загружено" "$R" '"ok":true'; PURL=$(echo "$R" | pj "d['url']")
has "ссылка ведёт в хранилище магазина" "$PURL" "/api/files/$DEMO/"
chk "фото открывается сотруднику магазина" "$(code -b /tmp/jar_dem "$BASE$PURL")" "200"
has "тип файла: image/png" "$(curl -s -m 20 -D - -o /dev/null -b /tmp/jar_dem "$BASE$PURL")" "content-type: image/png"
chk "фото без входа → 401" "$(code "$BASE$PURL")" "401"
chk "фото для другого магазина → 403" "$(code -b /tmp/jar_mgr "$BASE$PURL")" "403"
has "текстовый файл вместо фото отклонён" "$(up $DEMO /tmp/fake.png -b /tmp/jar_dem)" '"code":"image_invalid"'
has "слишком большой файл отклонён" "$(up $DEMO /tmp/big.png -b /tmp/jar_dem)" '"code":"image_too_large"'
chk "продавец не может загружать фото → 403" "$(up $DEMO /tmp/t.png -b /tmp/jar_ds -o /dev/null -w '%{http_code}')" "403"
chk "загрузка в чужой магазин → 403" "$(up $SHOP /tmp/t.png -b /tmp/jar_dem -o /dev/null -w '%{http_code}')" "403"
has "товар с фото создан" "$(rq POST /api/shops/$DEMO/products "$(mkp 'Товар с фото' "\"photoUrl\":\"$PURL\"," "$(V $S92 $WHITE 1000 0 0)")" -b /tmp/jar_dem)" '"ok":true'
FOREIGN_URL="/api/files/$SHOP/00000000-0000-4000-8000-000000000000.png"
has "ссылка на фото чужого магазина отклонена" "$(rq POST /api/shops/$DEMO/products "$(mkp 'Чужое фото' "\"photoUrl\":\"$FOREIGN_URL\"," "$(V $S92 $WHITE 1000 0 0)")" -b /tmp/jar_dem)" '"code":"photo_invalid"'
has "в списке виден превью-фото" "$(gq "/products?q=$(enc фото)" -b /tmp/jar_dem)" "$PURL"

# Языки
has "узбекский: список товаров" "$(gq /products -b /tmp/jar_dem -H 'Cookie: ks_locale=uz')" "Mahsulotlar"
has "узбекское название категории" "$(gq /products -b /tmp/jar_dem -H 'Cookie: ks_locale=uz')" "Futbolkalar"
has "узбекский: карточка товара" "$(gq /products/$PID -b /tmp/jar_dem -H 'Cookie: ks_locale=uz')" "Xarid (o‘rt.)"
has "узбекский: создание товара" "$(gq /products/new -b /tmp/jar_dem -H 'Cookie: ks_locale=uz')" "Yangi mahsulot"
chk "узбекский: нет кириллицы в интерфейсе страницы создания" "$(gq /products/new -b /tmp/jar_dem -H 'Cookie: ks_locale=uz' | sed -e 's/<script.*//' | grep -c 'Новый товар')" "0"

# Блокировка действует немедленно (двухфазно: между фазами раннер блокирует blockme в БД)
rm -f /tmp/jar_block; post /api/auth/login '{"login":"blockme","password":"Blockme-pass-1"}' -c /tmp/jar_block >/dev/null
chk "до блокировки доступ есть" "$(code -b /tmp/jar_block $BASE/dashboard)" "200"

echo; [ $FAILED -eq 0 ] && echo "Фаза 1 пройдена" || echo "Не пройдено: $FAILED"; exit $FAILED
