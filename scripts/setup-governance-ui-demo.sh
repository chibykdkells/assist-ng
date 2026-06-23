#!/usr/bin/env bash
set -euo pipefail

API="http://localhost:3007/api"
STAMP=$(date +%s)
SUFFIX=$(printf "%06d" $((STAMP % 1000000)))

EMAIL_B="govui-b-$STAMP@assist.local"
PHONE_B="+234800${SUFFIX}1"
EMAIL_C="govui-c-$STAMP@assist.local"
PHONE_C="+234800${SUFFIX}2"

register_and_verify() {
  local EMAIL=$1
  local PHONE=$2
  local LABEL=$3
  curl -s -X POST "$API/auth/register" -H "Content-Type: application/json" \
    -d "{\"email\":\"$EMAIL\",\"phone\":\"$PHONE\",\"password\":\"Password123!\",\"firstName\":\"GovUI\",\"lastName\":\"$LABEL\"}" > /dev/null
  curl -s -X POST "$API/auth/verify-email" -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL\"}" > /dev/null
  curl -s -X POST "$API/auth/verify-phone" -H "Content-Type: application/json" -d "{\"phone\":\"$PHONE\"}" > /dev/null
}
register_and_verify "$EMAIL_B" "$PHONE_B" "B"
register_and_verify "$EMAIL_C" "$PHONE_C" "C"

login() {
  curl -s -X POST "$API/auth/login" -H "Content-Type: application/json" -d "{\"email\":\"$1\",\"password\":\"Password123!\"}"
}
TOKEN_ADMIN=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login admin@assist.local)")
TOKEN_B=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_B")")
TOKEN_C=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_C")")

create_wallet_and_verify() {
  local TOKEN=$1
  local LABEL=$2
  curl -s -X POST "$API/wallets/create" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d "{\"firstName\":\"GovUI\",\"lastName\":\"$LABEL\",\"dateOfBirth\":\"1990-01-01\",\"state\":\"Lagos\",\"lga\":\"Ikeja\",\"city\":\"Ikeja\",\"address\":\"1 Test Close\"}" > /dev/null
  curl -s -X POST "$API/verifications/identity" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d "{\"nin\":\"12345678901\",\"bvn\":\"10987654321\",\"selfieReference\":\"ref-$LABEL-$STAMP\"}" > /dev/null
}
create_wallet_and_verify "$TOKEN_B" "B"
create_wallet_and_verify "$TOKEN_C" "C"

CREATE_GROUP=$(curl -s -X POST "$API/groups" -H "Authorization: Bearer $TOKEN_ADMIN" -H "Content-Type: application/json" \
  -d "{\"name\":\"Governance UI Demo $STAMP\",\"contributionAmount\":1000,\"contributionFrequency\":\"DAILY\",\"memberCap\":3,\"visibility\":\"PUBLIC\",\"collectionMethod\":\"WALLET\",\"adminFeeEnabled\":false,\"adminFeeAmount\":0,\"trustTier\":\"STANDARD\",\"enforcementMode\":\"LENIENT\",\"payoutMethod\":\"ROTATIONAL\"}")
GROUP_ID=$(node -e "console.log(JSON.parse(process.argv[1]).data.group.id)" "$CREATE_GROUP")
echo "GROUP_ID=$GROUP_ID"

join_group() {
  local TOKEN=$1
  curl -s -X POST "$API/groups/$GROUP_ID/join-consent" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d "{\"termsVersion\":\"v1.0\",\"adminFeeMode\":\"TOP_UP\"}" > /dev/null
  curl -s -X POST "$API/groups/$GROUP_ID/join" -H "Authorization: Bearer $TOKEN" > /dev/null
}
join_group "$TOKEN_B"
join_group "$TOKEN_C"

curl -s -X POST "$API/groups/$GROUP_ID/start" -H "Authorization: Bearer $TOKEN_ADMIN" > /dev/null
echo "Group started. Admin is group admin + member. 2 of 3 members (B, C) have no cycle yet — ready to propose reorder in the web UI."
echo "TOKEN_B=$TOKEN_B"
echo "TOKEN_C=$TOKEN_C"
