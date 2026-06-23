#!/usr/bin/env bash
set -euo pipefail

API="http://localhost:3007/api"
STAMP=$(date +%s)
SUFFIX=$(printf "%06d" $((STAMP % 1000000)))

register_and_verify() {
  curl -s -X POST "$API/auth/register" -H "Content-Type: application/json" \
    -d "{\"email\":\"$1\",\"phone\":\"$2\",\"password\":\"Password123!\",\"firstName\":\"Bal\",\"lastName\":\"$3\"}" > /dev/null
  curl -s -X POST "$API/auth/verify-email" -H "Content-Type: application/json" -d "{\"email\":\"$1\"}" > /dev/null
  curl -s -X POST "$API/auth/verify-phone" -H "Content-Type: application/json" -d "{\"phone\":\"$2\"}" > /dev/null
}
login() { curl -s -X POST "$API/auth/login" -H "Content-Type: application/json" -d "{\"email\":\"$1\",\"password\":\"Password123!\"}"; }
create_wallet_and_verify() {
  curl -s -X POST "$API/wallets/create" -H "Authorization: Bearer $1" -H "Content-Type: application/json" \
    -d "{\"firstName\":\"Bal\",\"lastName\":\"$2\",\"dateOfBirth\":\"1990-01-01\",\"state\":\"Lagos\",\"lga\":\"Ikeja\",\"city\":\"Ikeja\",\"address\":\"1 Test Close\"}" > /dev/null
  curl -s -X POST "$API/verifications/identity" -H "Authorization: Bearer $1" -H "Content-Type: application/json" \
    -d "{\"nin\":\"12345678901\",\"bvn\":\"10987654321\",\"selfieReference\":\"ref-$2-$STAMP\"}" > /dev/null
}

EMAIL_A="bal-a-$STAMP@assist.local"; PHONE_A="+234812${SUFFIX}1"
EMAIL_B="bal-b-$STAMP@assist.local"; PHONE_B="+234812${SUFFIX}2"
register_and_verify "$EMAIL_A" "$PHONE_A" "A"
register_and_verify "$EMAIL_B" "$PHONE_B" "B"
TOKEN_A=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_A")")
TOKEN_B=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_B")")
create_wallet_and_verify "$TOKEN_A" "A"
create_wallet_and_verify "$TOKEN_B" "B"

CREATE=$(curl -s -X POST "$API/groups" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" \
  -d "{\"name\":\"Balance Enforcement $STAMP\",\"contributionAmount\":1000,\"contributionFrequency\":\"DAILY\",\"memberCap\":2,\"visibility\":\"PUBLIC\",\"collectionMethod\":\"WALLET\",\"adminFeeEnabled\":false,\"adminFeeAmount\":0,\"trustTier\":\"STANDARD\",\"enforcementMode\":\"LENIENT\",\"payoutMethod\":\"ROTATIONAL\"}")
GROUP_ID=$(node -e "console.log(JSON.parse(process.argv[1]).data.group.id)" "$CREATE")
curl -s -X POST "$API/groups/$GROUP_ID/join-consent" -H "Authorization: Bearer $TOKEN_B" -H "Content-Type: application/json" -d '{"termsVersion":"v1.0","adminFeeMode":"TOP_UP"}' > /dev/null
curl -s -X POST "$API/groups/$GROUP_ID/join" -H "Authorization: Bearer $TOKEN_B" > /dev/null
curl -s -X POST "$API/groups/$GROUP_ID/start" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" -d '{}' > /dev/null
CYCLE1_ID=$(curl -s "$API/groups/$GROUP_ID/cycles" -H "Authorization: Bearer $TOKEN_A" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.cycles[0].id)")

echo "== A tries to pay with a 0 balance: should be blocked =="
curl -s -X POST "$API/cycles/$CYCLE1_ID/contributions/pay" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" -d "{\"idempotencyKey\":\"bal-pay-a1-$STAMP\"}"
echo

echo "== A deposits NGN 5000 =="
curl -s -X POST "$API/wallets/me/deposit" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" -d "{\"amount\":5000,\"idempotencyKey\":\"bal-deposit-a-$STAMP\"}"
echo

echo "== A pays again: should now succeed =="
curl -s -X POST "$API/cycles/$CYCLE1_ID/contributions/pay" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" -d "{\"idempotencyKey\":\"bal-pay-a1b-$STAMP\"}"
echo

echo "== A's balance should now be 5000 - 1000 = 4000 =="
curl -s "$API/wallets/me" -H "Authorization: Bearer $TOKEN_A" | node -e "console.log('A balance=', JSON.parse(require('fs').readFileSync(0,'utf8')).data.wallet.balance)"

echo "== DONE =="
