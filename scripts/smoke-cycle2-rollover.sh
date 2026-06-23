#!/usr/bin/env bash
set -euo pipefail

API="http://localhost:3007/api"
STAMP=$(date +%s)
SUFFIX=$(printf "%06d" $((STAMP % 1000000)))

jget() { python3 -c "import sys,json;d=json.load(sys.stdin);print(d$1)" 2>/dev/null || node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{const o=JSON.parse(d);console.log(eval('o'+process.argv[1]))})" "$1"; }

echo "== Register member A =="
EMAIL_A="rollover-a-$STAMP@assist.local"
PHONE_A="+234800${SUFFIX}1"
REG_A=$(curl -s -X POST "$API/auth/register" -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL_A\",\"phone\":\"$PHONE_A\",\"password\":\"Password123!\",\"firstName\":\"Rollover\",\"lastName\":\"A\"}")
echo "$REG_A"

echo "== Register member B =="
EMAIL_B="rollover-b-$STAMP@assist.local"
PHONE_B="+234800${SUFFIX}2"
REG_B=$(curl -s -X POST "$API/auth/register" -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL_B\",\"phone\":\"$PHONE_B\",\"password\":\"Password123!\",\"firstName\":\"Rollover\",\"lastName\":\"B\"}")
echo "$REG_B"

for EMAIL in "$EMAIL_A" "$EMAIL_B"; do
  curl -s -X POST "$API/auth/verify-email" -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL\"}" > /dev/null
done
for PHONE in "$PHONE_A" "$PHONE_B"; do
  curl -s -X POST "$API/auth/verify-phone" -H "Content-Type: application/json" -d "{\"phone\":\"$PHONE\"}" > /dev/null
done

echo "== Login both members =="
LOGIN_A=$(curl -s -X POST "$API/auth/login" -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL_A\",\"password\":\"Password123!\"}")
LOGIN_B=$(curl -s -X POST "$API/auth/login" -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL_B\",\"password\":\"Password123!\"}")
TOKEN_A=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$LOGIN_A")
TOKEN_B=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$LOGIN_B")
echo "tokenA len=${#TOKEN_A} tokenB len=${#TOKEN_B}"

create_wallet_and_verify() {
  local TOKEN=$1
  local LABEL=$2
  curl -s -X POST "$API/wallets/create" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d "{\"firstName\":\"Rollover\",\"lastName\":\"$LABEL\",\"dateOfBirth\":\"1990-01-01\",\"state\":\"Lagos\",\"lga\":\"Ikeja\",\"city\":\"Ikeja\",\"address\":\"1 Test Close\"}"
  echo
  curl -s -X POST "$API/verifications/identity" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d "{\"nin\":\"12345678901\",\"bvn\":\"10987654321\",\"selfieReference\":\"ref-$LABEL-$STAMP\"}"
  echo
}

echo "== Wallet + identity for both members =="
create_wallet_and_verify "$TOKEN_A" "A"
create_wallet_and_verify "$TOKEN_B" "B"

echo "== Member A creates group (becomes admin+member) =="
CREATE_GROUP=$(curl -s -X POST "$API/groups" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" \
  -d "{\"name\":\"Rollover Smoke $STAMP\",\"contributionAmount\":1000,\"contributionFrequency\":\"DAILY\",\"memberCap\":2,\"visibility\":\"PUBLIC\",\"collectionMethod\":\"WALLET\",\"adminFeeEnabled\":false,\"adminFeeAmount\":0,\"trustTier\":\"STANDARD\",\"enforcementMode\":\"LENIENT\",\"payoutMethod\":\"ROTATIONAL\"}")
echo "$CREATE_GROUP"
GROUP_ID=$(node -e "console.log(JSON.parse(process.argv[1]).data.group.id)" "$CREATE_GROUP")
echo "GROUP_ID=$GROUP_ID"

echo "== Member B consents and joins =="
CONSENT_B=$(curl -s -X POST "$API/groups/$GROUP_ID/join-consent" -H "Authorization: Bearer $TOKEN_B" -H "Content-Type: application/json" \
  -d "{\"termsVersion\":\"v1.0\",\"adminFeeMode\":\"TOP_UP\"}")
echo "$CONSENT_B"
JOIN_B=$(curl -s -X POST "$API/groups/$GROUP_ID/join" -H "Authorization: Bearer $TOKEN_B")
echo "$JOIN_B"

echo "== Member A starts group (creates cycle 1) =="
START=$(curl -s -X POST "$API/groups/$GROUP_ID/start" -H "Authorization: Bearer $TOKEN_A")
echo "$START"

echo "== Fetch cycles =="
CYCLES=$(curl -s "$API/groups/$GROUP_ID/cycles" -H "Authorization: Bearer $TOKEN_A")
echo "$CYCLES"
CYCLE1_ID=$(node -e "console.log(JSON.parse(process.argv[1]).data.cycles[0].id)" "$CYCLES")
echo "CYCLE1_ID=$CYCLE1_ID"

echo "== Both members pay cycle 1 =="
PAY_A1=$(curl -s -X POST "$API/cycles/$CYCLE1_ID/contributions/pay" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" -d "{\"idempotencyKey\":\"pay-a1-$STAMP\"}")
echo "$PAY_A1"
PAY_B1=$(curl -s -X POST "$API/cycles/$CYCLE1_ID/contributions/pay" -H "Authorization: Bearer $TOKEN_B" -H "Content-Type: application/json" -d "{\"idempotencyKey\":\"pay-b1-$STAMP\"}")
echo "$PAY_B1"

echo "== Process payout for cycle 1 (expect rollover to cycle 2) =="
PAYOUT1=$(curl -s -X POST "$API/cycles/$CYCLE1_ID/payouts/process" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" -d "{\"idempotencyKey\":\"payout-1-$STAMP\"}")
echo "$PAYOUT1"

echo "== Fetch cycles again, expect cycle 2 COLLECTING =="
CYCLES2=$(curl -s "$API/groups/$GROUP_ID/cycles" -H "Authorization: Bearer $TOKEN_A")
echo "$CYCLES2"
CYCLE2_ID=$(node -e "const cs=JSON.parse(process.argv[1]).data.cycles; console.log(cs[1].id)" "$CYCLES2")
echo "CYCLE2_ID=$CYCLE2_ID"

echo "== Both members pay cycle 2 =="
PAY_A2=$(curl -s -X POST "$API/cycles/$CYCLE2_ID/contributions/pay" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" -d "{\"idempotencyKey\":\"pay-a2-$STAMP\"}")
echo "$PAY_A2"
PAY_B2=$(curl -s -X POST "$API/cycles/$CYCLE2_ID/contributions/pay" -H "Authorization: Bearer $TOKEN_B" -H "Content-Type: application/json" -d "{\"idempotencyKey\":\"pay-b2-$STAMP\"}")
echo "$PAY_B2"

echo "== Process payout for cycle 2 (expect group COMPLETED, no cycle 3) =="
PAYOUT2=$(curl -s -X POST "$API/cycles/$CYCLE2_ID/payouts/process" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" -d "{\"idempotencyKey\":\"payout-2-$STAMP\"}")
echo "$PAYOUT2"

echo "== Final group detail =="
DETAIL=$(curl -s "$API/groups/$GROUP_ID" -H "Authorization: Bearer $TOKEN_A")
echo "$DETAIL"

echo "== DONE =="
