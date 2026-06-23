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

LENDER_EMAIL="p2p-lender-$STAMP@assist.local"; LENDER_PHONE="+234818${SUFFIX}1"
BORROWER_EMAIL="p2p-borrower-$STAMP@assist.local"; BORROWER_PHONE="+234818${SUFFIX}2"
LENDER_TOKEN=$(register_login "$LENDER_EMAIL" "$LENDER_PHONE" "P2P" "Lender")
BORROWER_TOKEN=$(register_login "$BORROWER_EMAIL" "$BORROWER_PHONE" "P2P" "Borrower")

curl -s -X POST "$API/wallets/create" -H "Authorization: Bearer $LENDER_TOKEN" -H "Content-Type: application/json" \
  -d '{"firstName":"P2P","lastName":"Lender","dateOfBirth":"1990-01-01","state":"Lagos","lga":"Ikeja","city":"Ikeja","address":"1 Lender Close"}' > /dev/null
curl -s -X POST "$API/wallets/create" -H "Authorization: Bearer $BORROWER_TOKEN" -H "Content-Type: application/json" \
  -d '{"firstName":"P2P","lastName":"Borrower","dateOfBirth":"1990-01-01","state":"Lagos","lga":"Ikeja","city":"Ikeja","address":"1 Borrower Close"}' > /dev/null

echo "== Propose agreement before lender has funds: should still succeed (funds only checked on accept) =="
DUE_AT=$(node -e "console.log(new Date(Date.now()+7*24*60*60*1000).toISOString())")
PROPOSAL=$(curl -s -X POST "$API/p2p-agreements" -H "Authorization: Bearer $LENDER_TOKEN" -H "Content-Type: application/json" \
  -d "{\"borrowerEmail\":\"$BORROWER_EMAIL\",\"principalAmount\":10000,\"interestAmount\":1000,\"purpose\":\"Smoke test loan\",\"dueAt\":\"$DUE_AT\"}")
echo "$PROPOSAL"
AGREEMENT_ID=$(echo "$PROPOSAL" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.agreement.id)")
echo

echo "== Borrower accepts before lender has funds: should fail with insufficient balance =="
curl -s -X POST "$API/p2p-agreements/$AGREEMENT_ID/respond" -H "Authorization: Bearer $BORROWER_TOKEN" -H "Content-Type: application/json" -d '{"status":"ACCEPTED"}'
echo

echo "== Lender deposits funds =="
curl -s -X POST "$API/wallets/me/deposit" -H "Authorization: Bearer $LENDER_TOKEN" -H "Content-Type: application/json" \
  -d "{\"amount\":20000,\"idempotencyKey\":\"p2p-smoke-deposit-$STAMP\"}" > /dev/null

echo "== Borrower accepts now: should succeed and disburse funds =="
curl -s -X POST "$API/p2p-agreements/$AGREEMENT_ID/respond" -H "Authorization: Bearer $BORROWER_TOKEN" -H "Content-Type: application/json" -d '{"status":"ACCEPTED"}'
echo

echo "== Balances after disbursement: lender should drop 10000, borrower should gain 10000 =="
curl -s "$API/wallets/me" -H "Authorization: Bearer $LENDER_TOKEN" | node -e "console.log('lender balance=', JSON.parse(require('fs').readFileSync(0,'utf8')).data.wallet.balance)"
curl -s "$API/wallets/me" -H "Authorization: Bearer $BORROWER_TOKEN" | node -e "console.log('borrower balance=', JSON.parse(require('fs').readFileSync(0,'utf8')).data.wallet.balance)"

echo "== Borrower tries to repay more than outstanding (11000): should fail =="
curl -s -X POST "$API/p2p-agreements/$AGREEMENT_ID/repay" -H "Authorization: Bearer $BORROWER_TOKEN" -H "Content-Type: application/json" \
  -d "{\"amount\":99999,\"idempotencyKey\":\"p2p-smoke-repay-toomuch-$STAMP\"}"
echo

echo "== Borrower repays partial 5000 =="
curl -s -X POST "$API/p2p-agreements/$AGREEMENT_ID/repay" -H "Authorization: Bearer $BORROWER_TOKEN" -H "Content-Type: application/json" \
  -d "{\"amount\":5000,\"idempotencyKey\":\"p2p-smoke-repay-1-$STAMP\"}"
echo

echo "== Borrower tops up wallet to cover the remaining 6000 (owes interest beyond the 10000 disbursed) =="
curl -s -X POST "$API/wallets/me/deposit" -H "Authorization: Bearer $BORROWER_TOKEN" -H "Content-Type: application/json" \
  -d "{\"amount\":2000,\"idempotencyKey\":\"p2p-smoke-borrower-topup-$STAMP\"}" > /dev/null

echo "== Borrower repays remaining 6000 (total repayable was 11000): should complete the agreement =="
curl -s -X POST "$API/p2p-agreements/$AGREEMENT_ID/repay" -H "Authorization: Bearer $BORROWER_TOKEN" -H "Content-Type: application/json" \
  -d "{\"amount\":6000,\"idempotencyKey\":\"p2p-smoke-repay-2-$STAMP\"}"
echo

echo "== Agreement detail should show COMPLETED with two repayments =="
curl -s "$API/p2p-agreements/$AGREEMENT_ID" -H "Authorization: Bearer $LENDER_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.agreement.status, d.data.repayments.map(r=>r.amount))"

echo "== Try to repay an already-completed agreement: should conflict =="
curl -s -X POST "$API/p2p-agreements/$AGREEMENT_ID/repay" -H "Authorization: Bearer $BORROWER_TOKEN" -H "Content-Type: application/json" \
  -d "{\"amount\":1,\"idempotencyKey\":\"p2p-smoke-repay-3-$STAMP\"}"
echo

echo "== DEFAULT SCENARIO: propose a second agreement, accept, force it overdue, evaluate =="
DUE_AT2=$(node -e "console.log(new Date(Date.now()+7*24*60*60*1000).toISOString())")
PROPOSAL2=$(curl -s -X POST "$API/p2p-agreements" -H "Authorization: Bearer $LENDER_TOKEN" -H "Content-Type: application/json" \
  -d "{\"borrowerEmail\":\"$BORROWER_EMAIL\",\"principalAmount\":2000,\"dueAt\":\"$DUE_AT2\"}")
AGREEMENT_ID2=$(echo "$PROPOSAL2" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.agreement.id)")
curl -s -X POST "$API/p2p-agreements/$AGREEMENT_ID2/respond" -H "Authorization: Bearer $BORROWER_TOKEN" -H "Content-Type: application/json" -d '{"status":"ACCEPTED"}' > /dev/null

PSQL="/c/Program Files/PostgreSQL/15/bin/psql.exe"; export PGPASSWORD="assist"
"$PSQL" -h localhost -U assist -d assist -c "UPDATE \"P2PAgreement\" SET \"dueAt\" = NOW() - INTERVAL '1 day' WHERE id = '$AGREEMENT_ID2';" > /dev/null

echo "== Evaluate the overdue agreement: should mark DEFAULTED =="
curl -s -X POST "$API/p2p-agreements/$AGREEMENT_ID2/evaluate" -H "Authorization: Bearer $LENDER_TOKEN"
echo

echo "== DONE =="
