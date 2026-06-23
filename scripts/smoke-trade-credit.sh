#!/usr/bin/env bash
set -euo pipefail

API="http://localhost:3007/api"
STAMP=$(date +%s)
SUFFIX=$(printf "%06d" $((STAMP % 1000000)))

register_login() {
  local EMAIL="$1" PHONE="$2" FIRST="$3" LAST="$4"
  curl -s -X POST "$API/auth/register" -H "Content-Type: application/json" \
    -d "{\"email\":\"$EMAIL\",\"phone\":\"$PHONE\",\"password\":\"Password123!\",\"firstName\":\"$FIRST\",\"lastName\":\"$LAST\"}" > /dev/null
  curl -s -X POST "$API/auth/verify-email" -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL\"}" > /dev/null
  curl -s -X POST "$API/auth/verify-phone" -H "Content-Type: application/json" -d "{\"phone\":\"$PHONE\"}" > /dev/null
  curl -s -X POST "$API/auth/login" -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL\",\"password\":\"Password123!\"}" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.tokens.accessToken)"
}

S_EMAIL="tc-supplier-$STAMP@assist.local"; S_PHONE="+234818${SUFFIX}7"
B_EMAIL="tc-buyer-$STAMP@assist.local"; B_PHONE="+234818${SUFFIX}8"
S_TOKEN=$(register_login "$S_EMAIL" "$S_PHONE" "TC" "Supplier")
B_TOKEN=$(register_login "$B_EMAIL" "$B_PHONE" "TC" "Buyer")

curl -s -X POST "$API/wallets/create" -H "Authorization: Bearer $B_TOKEN" -H "Content-Type: application/json" \
  -d '{"firstName":"TC","lastName":"Buyer","dateOfBirth":"1990-01-01","state":"Lagos","lga":"Ikeja","city":"Ikeja","address":"1 Buyer Close Street"}' > /dev/null
curl -s -X POST "$API/wallets/create" -H "Authorization: Bearer $S_TOKEN" -H "Content-Type: application/json" \
  -d '{"firstName":"TC","lastName":"Supplier","dateOfBirth":"1990-01-01","state":"Lagos","lga":"Ikeja","city":"Ikeja","address":"1 Supplier Close Street"}' > /dev/null

echo "== Supplier looks up the buyer's trust profile before proposing =="
curl -s "$API/trade-credit/buyer-lookup?email=$B_EMAIL" -H "Authorization: Bearer $S_TOKEN"
echo

echo "== Supplier proposes trade credit (no funds move yet) =="
DUE_AT=$(node -e "console.log(new Date(Date.now()+7*24*60*60*1000).toISOString())")
PROPOSAL=$(curl -s -X POST "$API/trade-credit" -H "Authorization: Bearer $S_TOKEN" -H "Content-Type: application/json" \
  -d "{\"buyerEmail\":\"$B_EMAIL\",\"goodsDescription\":\"500 bags of cement\",\"creditAmount\":5000,\"dueAt\":\"$DUE_AT\"}")
echo "$PROPOSAL"
AGREEMENT_ID=$(echo "$PROPOSAL" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.agreement.id)")
echo

echo "== Confirm no wallet funds moved on propose (buyer balance should still be 0) =="
curl -s "$API/wallets/me" -H "Authorization: Bearer $B_TOKEN" | node -e "console.log('buyer balance=', JSON.parse(require('fs').readFileSync(0,'utf8')).data.wallet.balance)"

echo "== Buyer accepts (still no funds move — goods exchanged off-platform) =="
curl -s -X POST "$API/trade-credit/$AGREEMENT_ID/respond" -H "Authorization: Bearer $B_TOKEN" -H "Content-Type: application/json" -d '{"status":"ACCEPTED"}'
echo
curl -s "$API/wallets/me" -H "Authorization: Bearer $B_TOKEN" | node -e "console.log('buyer balance after accept=', JSON.parse(require('fs').readFileSync(0,'utf8')).data.wallet.balance)"

echo "== Buyer tries to repay without funds: should fail =="
curl -s -X POST "$API/trade-credit/$AGREEMENT_ID/repay" -H "Authorization: Bearer $B_TOKEN" -H "Content-Type: application/json" \
  -d "{\"amount\":5000,\"idempotencyKey\":\"tc-smoke-repay-1-$STAMP\"}"
echo

echo "== Buyer deposits and repays in full =="
curl -s -X POST "$API/wallets/me/deposit" -H "Authorization: Bearer $B_TOKEN" -H "Content-Type: application/json" -d "{\"amount\":5000,\"idempotencyKey\":\"tc-smoke-deposit-$STAMP\"}" > /dev/null
curl -s -X POST "$API/trade-credit/$AGREEMENT_ID/repay" -H "Authorization: Bearer $B_TOKEN" -H "Content-Type: application/json" \
  -d "{\"amount\":5000,\"idempotencyKey\":\"tc-smoke-repay-2-$STAMP\"}"
echo

echo "== Supplier's wallet should now show the 5000 credit =="
curl -s "$API/wallets/me" -H "Authorization: Bearer $S_TOKEN" | node -e "console.log('supplier balance=', JSON.parse(require('fs').readFileSync(0,'utf8')).data.wallet.balance)"

echo "== Agreement detail: COMPLETED =="
curl -s "$API/trade-credit/$AGREEMENT_ID" -H "Authorization: Bearer $S_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.agreement.status, d.data.supplierName, d.data.buyerName)"

echo "== Buyer's ATS score should now show +5 ON_TIME_PAYMENT =="
curl -s "$API/users/me/assist-score" -H "Authorization: Bearer $B_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.events.map(e=>e.eventType+':'+e.points))"

echo "== DEFAULT SCENARIO =="
PROPOSAL2=$(curl -s -X POST "$API/trade-credit" -H "Authorization: Bearer $S_TOKEN" -H "Content-Type: application/json" \
  -d "{\"buyerEmail\":\"$B_EMAIL\",\"goodsDescription\":\"200 bags of rice\",\"creditAmount\":2000,\"dueAt\":\"$DUE_AT\"}")
AGREEMENT_ID2=$(echo "$PROPOSAL2" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.agreement.id)")
curl -s -X POST "$API/trade-credit/$AGREEMENT_ID2/respond" -H "Authorization: Bearer $B_TOKEN" -H "Content-Type: application/json" -d '{"status":"ACCEPTED"}' > /dev/null

PSQL="/c/Program Files/PostgreSQL/15/bin/psql.exe"; export PGPASSWORD="assist"
"$PSQL" -h localhost -U assist -d assist -c "UPDATE \"TradeCreditAgreement\" SET \"dueAt\" = NOW() - INTERVAL '1 day' WHERE id = '$AGREEMENT_ID2';" > /dev/null

echo "== Evaluate overdue: should mark DEFAULTED =="
curl -s -X POST "$API/trade-credit/$AGREEMENT_ID2/evaluate" -H "Authorization: Bearer $S_TOKEN"
echo

echo "== Buyer's ATS score should now also show -20 DEFAULT =="
curl -s "$API/users/me/assist-score" -H "Authorization: Bearer $B_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.events.map(e=>e.eventType+':'+e.points))"

echo "== Platform admin oversight =="
ADMIN_TOKEN=$(curl -s -X POST "$API/auth/login" -H "Content-Type: application/json" -d '{"email":"admin@assist.local","password":"Password123!"}' | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.tokens.accessToken)")
curl -s "$API/admin/trade-credit" -H "Authorization: Bearer $ADMIN_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(JSON.stringify(d.data.summary))"

echo "== DONE =="
