#!/usr/bin/env bash
set -euo pipefail

API="http://localhost:3007/api"
STAMP=$(date +%s)
SUFFIX=$(printf "%06d" $((STAMP % 1000000)))

register_and_verify() {
  curl -s -X POST "$API/auth/register" -H "Content-Type: application/json" \
    -d "{\"email\":\"$1\",\"phone\":\"$2\",\"password\":\"Password123!\",\"firstName\":\"Coop\",\"lastName\":\"$3\"}" > /dev/null
  curl -s -X POST "$API/auth/verify-email" -H "Content-Type: application/json" -d "{\"email\":\"$1\"}" > /dev/null
  curl -s -X POST "$API/auth/verify-phone" -H "Content-Type: application/json" -d "{\"phone\":\"$2\"}" > /dev/null
}
login() { curl -s -X POST "$API/auth/login" -H "Content-Type: application/json" -d "{\"email\":\"$1\",\"password\":\"Password123!\"}"; }

EMAIL_A="coop-a-$STAMP@assist.local"; PHONE_A="+234810${SUFFIX}1"
EMAIL_B="coop-b-$STAMP@assist.local"; PHONE_B="+234810${SUFFIX}2"
register_and_verify "$EMAIL_A" "$PHONE_A" "A"
register_and_verify "$EMAIL_B" "$PHONE_B" "B"
TOKEN_A=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_A")")
TOKEN_B=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_B")")

echo "== A creates a cooperative =="
CREATE=$(curl -s -X POST "$API/cooperatives" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" \
  -d "{\"name\":\"Coop Smoke $STAMP\",\"description\":\"Test cooperative\"}")
echo "$CREATE"
COOP_ID=$(node -e "console.log(JSON.parse(process.argv[1]).data.cooperative.id)" "$CREATE")
echo "COOP_ID=$COOP_ID"

echo "== B cannot view it yet (not a member) =="
curl -s "$API/cooperatives/$COOP_ID" -H "Authorization: Bearer $TOKEN_B"
echo

echo "== A adds B as a member =="
curl -s -X POST "$API/cooperatives/$COOP_ID/members" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL_B\"}"
echo

echo "== B can now view the cooperative =="
curl -s "$API/cooperatives/$COOP_ID" -H "Authorization: Bearer $TOKEN_B"
echo

echo "== A creates a group under this cooperative =="
GROUP=$(curl -s -X POST "$API/groups" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" \
  -d "{\"name\":\"Coop Group $STAMP\",\"contributionAmount\":1000,\"contributionFrequency\":\"DAILY\",\"memberCap\":2,\"visibility\":\"PUBLIC\",\"collectionMethod\":\"WALLET\",\"adminFeeEnabled\":false,\"adminFeeAmount\":0,\"trustTier\":\"STANDARD\",\"enforcementMode\":\"STANDARD\",\"payoutMethod\":\"ROTATIONAL\",\"cooperativeId\":\"$COOP_ID\"}")
echo "$GROUP"

echo "== B cannot create a group under this cooperative (not an admin) =="
curl -s -X POST "$API/groups" -H "Authorization: Bearer $TOKEN_B" -H "Content-Type: application/json" \
  -d "{\"name\":\"Coop Group B $STAMP\",\"contributionAmount\":1000,\"contributionFrequency\":\"DAILY\",\"memberCap\":2,\"visibility\":\"PUBLIC\",\"collectionMethod\":\"WALLET\",\"adminFeeEnabled\":false,\"adminFeeAmount\":0,\"trustTier\":\"STANDARD\",\"enforcementMode\":\"STANDARD\",\"payoutMethod\":\"ROTATIONAL\",\"cooperativeId\":\"$COOP_ID\"}"
echo

echo "== Cooperative detail now shows the group =="
curl -s "$API/cooperatives/$COOP_ID" -H "Authorization: Bearer $TOKEN_A"
echo

echo "== DONE =="
