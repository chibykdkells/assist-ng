#!/usr/bin/env bash
set -euo pipefail

API="http://localhost:3007/api"
STAMP=$(date +%s)
SUFFIX=$(printf "%06d" $((STAMP % 1000000)))

EMAIL="withdraw-a-$STAMP@assist.local"; PHONE="+234813${SUFFIX}1"
curl -s -X POST "$API/auth/register" -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"phone\":\"$PHONE\",\"password\":\"Password123!\",\"firstName\":\"Withdraw\",\"lastName\":\"A\"}" > /dev/null
curl -s -X POST "$API/auth/verify-email" -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL\"}" > /dev/null
curl -s -X POST "$API/auth/verify-phone" -H "Content-Type: application/json" -d "{\"phone\":\"$PHONE\"}" > /dev/null
TOKEN=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(curl -s -X POST "$API/auth/login" -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL\",\"password\":\"Password123!\"}")")
curl -s -X POST "$API/wallets/create" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"firstName":"Withdraw","lastName":"A","dateOfBirth":"1990-01-01","state":"Lagos","lga":"Ikeja","city":"Ikeja","address":"1 Test Close"}' > /dev/null

echo "== Withdraw with 0 balance: should be blocked =="
curl -s -X POST "$API/wallets/me/withdraw" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"amount\":1000,\"idempotencyKey\":\"withdraw-fail-$STAMP\"}"
echo

echo "== Deposit NGN 5000 =="
curl -s -X POST "$API/wallets/me/deposit" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"amount\":5000,\"idempotencyKey\":\"withdraw-deposit-$STAMP\"}" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log('balance after deposit=', d.data.wallet.balance)"

echo "== Withdraw NGN 2000 (within balance): should succeed =="
curl -s -X POST "$API/wallets/me/withdraw" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"amount\":2000,\"idempotencyKey\":\"withdraw-ok-$STAMP\"}"
echo

echo "== Withdraw NGN 9000 (more than remaining 3000): should be blocked with exact shortfall =="
curl -s -X POST "$API/wallets/me/withdraw" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"amount\":9000,\"idempotencyKey\":\"withdraw-toomuch-$STAMP\"}"
echo

echo "== Final balance should be 3000 =="
curl -s "$API/wallets/me" -H "Authorization: Bearer $TOKEN" | node -e "console.log('final balance=', JSON.parse(require('fs').readFileSync(0,'utf8')).data.wallet.balance)"

echo "== Transaction history =="
curl -s "$API/wallets/me/transactions" -H "Authorization: Bearer $TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.transactions.map(t=>t.type+':'+t.amount+':'+t.status))"

echo "== DONE =="
