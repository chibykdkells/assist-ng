#!/usr/bin/env bash
set -euo pipefail

API="http://localhost:3007/api"
PSQL="/c/Program Files/PostgreSQL/15/bin/psql.exe"
export PGPASSWORD="assist"
STAMP=$(date +%s)
SUFFIX=$(printf "%06d" $((STAMP % 1000000)))

register_and_verify() {
  curl -s -X POST "$API/auth/register" -H "Content-Type: application/json" \
    -d "{\"email\":\"$1\",\"phone\":\"$2\",\"password\":\"Password123!\",\"firstName\":\"Rec\",\"lastName\":\"$3\"}" > /dev/null
  curl -s -X POST "$API/auth/verify-email" -H "Content-Type: application/json" -d "{\"email\":\"$1\"}" > /dev/null
  curl -s -X POST "$API/auth/verify-phone" -H "Content-Type: application/json" -d "{\"phone\":\"$2\"}" > /dev/null
}
login() { curl -s -X POST "$API/auth/login" -H "Content-Type: application/json" -d "{\"email\":\"$1\",\"password\":\"Password123!\"}"; }
create_wallet_and_verify() {
  curl -s -X POST "$API/wallets/create" -H "Authorization: Bearer $1" -H "Content-Type: application/json" \
    -d "{\"firstName\":\"Rec\",\"lastName\":\"$2\",\"dateOfBirth\":\"1990-01-01\",\"state\":\"Lagos\",\"lga\":\"Ikeja\",\"city\":\"Ikeja\",\"address\":\"1 Test Close\"}" > /dev/null
  curl -s -X POST "$API/verifications/identity" -H "Authorization: Bearer $1" -H "Content-Type: application/json" \
    -d "{\"nin\":\"12345678901\",\"bvn\":\"10987654321\",\"selfieReference\":\"ref-$2-$STAMP\"}" > /dev/null
}

EMAIL_A="rec-a-$STAMP@assist.local"; PHONE_A="+234809${SUFFIX}1"
EMAIL_B="rec-b-$STAMP@assist.local"; PHONE_B="+234809${SUFFIX}2"
register_and_verify "$EMAIL_A" "$PHONE_A" "A"
register_and_verify "$EMAIL_B" "$PHONE_B" "B"
TOKEN_A=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_A")")
TOKEN_B=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_B")")
create_wallet_and_verify "$TOKEN_A" "A"
create_wallet_and_verify "$TOKEN_B" "B"

echo "== Create PREMIUM_TRUST / STRICT group (A admin), B joins, start =="
CREATE=$(curl -s -X POST "$API/groups" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" \
  -d "{\"name\":\"Recovery Debit $STAMP\",\"contributionAmount\":1000,\"contributionFrequency\":\"DAILY\",\"memberCap\":2,\"visibility\":\"PUBLIC\",\"collectionMethod\":\"WALLET\",\"adminFeeEnabled\":false,\"adminFeeAmount\":0,\"trustTier\":\"PREMIUM_TRUST\",\"enforcementMode\":\"STRICT\",\"payoutMethod\":\"ROTATIONAL\"}")
GROUP_ID=$(node -e "console.log(JSON.parse(process.argv[1]).data.group.id)" "$CREATE")
echo "GROUP_ID=$GROUP_ID"
curl -s -X POST "$API/groups/$GROUP_ID/join-consent" -H "Authorization: Bearer $TOKEN_B" -H "Content-Type: application/json" -d '{"termsVersion":"v1.0","adminFeeMode":"TOP_UP"}' > /dev/null
curl -s -X POST "$API/groups/$GROUP_ID/join" -H "Authorization: Bearer $TOKEN_B" > /dev/null
curl -s -X POST "$API/groups/$GROUP_ID/start" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" -d '{}' > /dev/null

CYCLE1_ID=$(curl -s "$API/groups/$GROUP_ID/cycles" -H "Authorization: Bearer $TOKEN_A" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.cycles[0].id)")
echo "CYCLE1_ID=$CYCLE1_ID (recipient should be A)"

echo "== Both pay cycle 1, process payout (A receives a payout, becoming recovery-eligible later) =="
curl -s -X POST "$API/cycles/$CYCLE1_ID/contributions/pay" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" -d "{\"idempotencyKey\":\"rec-pay-a1-$STAMP\"}" > /dev/null
curl -s -X POST "$API/cycles/$CYCLE1_ID/contributions/pay" -H "Authorization: Bearer $TOKEN_B" -H "Content-Type: application/json" -d "{\"idempotencyKey\":\"rec-pay-b1-$STAMP\"}" > /dev/null
PAYOUT1=$(curl -s -X POST "$API/cycles/$CYCLE1_ID/payouts/process" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" -d "{\"idempotencyKey\":\"rec-payout-1-$STAMP\"}")
CYCLE2_ID=$(echo "$PAYOUT1" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.nextCycle.id)")
echo "CYCLE2_ID=$CYCLE2_ID (recipient should be B; A must pay into it and is now recovery-eligible if A defaults)"

echo "== B pays cycle 2; A does NOT pay (A already has a completed payout from cycle 1) =="
curl -s -X POST "$API/cycles/$CYCLE2_ID/contributions/pay" -H "Authorization: Bearer $TOKEN_B" -H "Content-Type: application/json" -d "{\"idempotencyKey\":\"rec-pay-b2-$STAMP\"}" > /dev/null

echo "== Backdate cycle 2 dueAt to 1 hour ago (STRICT mode = immediate default, no grace) =="
"$PSQL" -h localhost -U assist -d assist -t -c "UPDATE \"ContributionCycle\" SET \"dueAt\" = now() - interval '1 hour' WHERE id = '$CYCLE2_ID';" > /dev/null

echo "== Evaluate cycle 2: expect system recovery debit for A, cycle becomes READY_TO_PAY automatically =="
EVAL=$(curl -s -X POST "$API/cycles/$CYCLE2_ID/evaluate" -H "Authorization: Bearer $TOKEN_A")
echo "$EVAL"

echo ""
echo "== Final cycle 2 state =="
curl -s "$API/cycles/$CYCLE2_ID" -H "Authorization: Bearer $TOKEN_A" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')).data.cycle; console.log('state=',d.state,'collectedTotal=',d.collectedTotal,'expectedTotal=',d.expectedTotal,'payments=',d.payments.map(p=>p.memberName+':'+p.status))"

echo ""
echo "== DONE =="
