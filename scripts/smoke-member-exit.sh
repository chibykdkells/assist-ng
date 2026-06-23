#!/usr/bin/env bash
set -euo pipefail

API="http://localhost:3007/api"
STAMP=$(date +%s)
SUFFIX=$(printf "%06d" $((STAMP % 1000000)))

register_and_verify() {
  local EMAIL=$1
  local PHONE=$2
  local LABEL=$3
  curl -s -X POST "$API/auth/register" -H "Content-Type: application/json" \
    -d "{\"email\":\"$EMAIL\",\"phone\":\"$PHONE\",\"password\":\"Password123!\",\"firstName\":\"Exit\",\"lastName\":\"$LABEL\"}" > /dev/null
  curl -s -X POST "$API/auth/verify-email" -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL\"}" > /dev/null
  curl -s -X POST "$API/auth/verify-phone" -H "Content-Type: application/json" -d "{\"phone\":\"$PHONE\"}" > /dev/null
}
login() {
  curl -s -X POST "$API/auth/login" -H "Content-Type: application/json" -d "{\"email\":\"$1\",\"password\":\"Password123!\"}"
}
create_wallet_and_verify() {
  local TOKEN=$1
  local LABEL=$2
  curl -s -X POST "$API/wallets/create" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d "{\"firstName\":\"Exit\",\"lastName\":\"$LABEL\",\"dateOfBirth\":\"1990-01-01\",\"state\":\"Lagos\",\"lga\":\"Ikeja\",\"city\":\"Ikeja\",\"address\":\"1 Test Close\"}" > /dev/null
  curl -s -X POST "$API/verifications/identity" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d "{\"nin\":\"12345678901\",\"bvn\":\"10987654321\",\"selfieReference\":\"ref-$LABEL-$STAMP\"}" > /dev/null
}
join_group() {
  local TOKEN=$1
  local GROUP_ID=$2
  curl -s -X POST "$API/groups/$GROUP_ID/join-consent" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d "{\"termsVersion\":\"v1.0\",\"adminFeeMode\":\"TOP_UP\"}" > /dev/null
  curl -s -X POST "$API/groups/$GROUP_ID/join" -H "Authorization: Bearer $TOKEN" > /dev/null
}

echo "=========================================="
echo "SCENARIO 1: continue-without-member"
echo "=========================================="

EMAIL_A1="exit1-a-$STAMP@assist.local"; PHONE_A1="+234801${SUFFIX}1"
EMAIL_B1="exit1-b-$STAMP@assist.local"; PHONE_B1="+234801${SUFFIX}2"
EMAIL_C1="exit1-c-$STAMP@assist.local"; PHONE_C1="+234801${SUFFIX}3"
register_and_verify "$EMAIL_A1" "$PHONE_A1" "A1"
register_and_verify "$EMAIL_B1" "$PHONE_B1" "B1"
register_and_verify "$EMAIL_C1" "$PHONE_C1" "C1"
TOKEN_A1=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_A1")")
TOKEN_B1=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_B1")")
TOKEN_C1=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_C1")")
create_wallet_and_verify "$TOKEN_A1" "A1"
create_wallet_and_verify "$TOKEN_B1" "B1"
create_wallet_and_verify "$TOKEN_C1" "C1"

CREATE1=$(curl -s -X POST "$API/groups" -H "Authorization: Bearer $TOKEN_A1" -H "Content-Type: application/json" \
  -d "{\"name\":\"Exit Smoke 1 $STAMP\",\"contributionAmount\":1000,\"contributionFrequency\":\"DAILY\",\"memberCap\":3,\"visibility\":\"PUBLIC\",\"collectionMethod\":\"WALLET\",\"adminFeeEnabled\":false,\"adminFeeAmount\":0,\"trustTier\":\"STANDARD\",\"enforcementMode\":\"LENIENT\",\"payoutMethod\":\"ROTATIONAL\"}")
GROUP1_ID=$(node -e "console.log(JSON.parse(process.argv[1]).data.group.id)" "$CREATE1")
echo "GROUP1_ID=$GROUP1_ID"
join_group "$TOKEN_B1" "$GROUP1_ID"
join_group "$TOKEN_C1" "$GROUP1_ID"
curl -s -X POST "$API/groups/$GROUP1_ID/start" -H "Authorization: Bearer $TOKEN_A1" > /dev/null

USERID_C1=$(curl -s "$API/auth/me" -H "Authorization: Bearer $TOKEN_C1" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.user.id)")
echo "USERID_C1=$USERID_C1 (will exit this member; recipient of cycle 1 is A1, so C1 is safe to remove)"

PROPOSAL1=$(curl -s -X POST "$API/groups/$GROUP1_ID/governance/member-exit-proposals" -H "Authorization: Bearer $TOKEN_A1" -H "Content-Type: application/json" \
  -d "{\"targetUserId\":\"$USERID_C1\",\"reason\":\"Member reported permanent inability to continue.\"}")
echo "$PROPOSAL1"
PROPOSAL1_ID=$(node -e "console.log(JSON.parse(process.argv[1]).data.proposal.id)" "$PROPOSAL1")

echo "== Cycle should now be MEMBER_EXIT_REVIEW (paused) =="
curl -s "$API/groups/$GROUP1_ID/cycles" -H "Authorization: Bearer $TOKEN_A1"
echo

echo "== A1 and B1 vote to continue without member (APPROVE) =="
curl -s -X POST "$API/governance/proposals/$PROPOSAL1_ID/votes" -H "Authorization: Bearer $TOKEN_A1" -H "Content-Type: application/json" -d '{"vote":"APPROVE"}' > /dev/null
VOTE2=$(curl -s -X POST "$API/governance/proposals/$PROPOSAL1_ID/votes" -H "Authorization: Bearer $TOKEN_B1" -H "Content-Type: application/json" -d '{"vote":"APPROVE"}')
echo "$VOTE2"

echo "== Group detail: C1 should be REMOVED, cycle should resume COLLECTING =="
curl -s "$API/groups/$GROUP1_ID" -H "Authorization: Bearer $TOKEN_A1"
echo
curl -s "$API/groups/$GROUP1_ID/cycles" -H "Authorization: Bearer $TOKEN_A1"
echo

echo "=========================================="
echo "SCENARIO 2: terminate group"
echo "=========================================="

EMAIL_A2="exit2-a-$STAMP@assist.local"; PHONE_A2="+234802${SUFFIX}1"
EMAIL_B2="exit2-b-$STAMP@assist.local"; PHONE_B2="+234802${SUFFIX}2"
EMAIL_C2="exit2-c-$STAMP@assist.local"; PHONE_C2="+234802${SUFFIX}3"
register_and_verify "$EMAIL_A2" "$PHONE_A2" "A2"
register_and_verify "$EMAIL_B2" "$PHONE_B2" "B2"
register_and_verify "$EMAIL_C2" "$PHONE_C2" "C2"
TOKEN_A2=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_A2")")
TOKEN_B2=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_B2")")
TOKEN_C2=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_C2")")
create_wallet_and_verify "$TOKEN_A2" "A2"
create_wallet_and_verify "$TOKEN_B2" "B2"
create_wallet_and_verify "$TOKEN_C2" "C2"

CREATE2=$(curl -s -X POST "$API/groups" -H "Authorization: Bearer $TOKEN_A2" -H "Content-Type: application/json" \
  -d "{\"name\":\"Exit Smoke 2 $STAMP\",\"contributionAmount\":1000,\"contributionFrequency\":\"DAILY\",\"memberCap\":3,\"visibility\":\"PUBLIC\",\"collectionMethod\":\"WALLET\",\"adminFeeEnabled\":false,\"adminFeeAmount\":0,\"trustTier\":\"STANDARD\",\"enforcementMode\":\"LENIENT\",\"payoutMethod\":\"ROTATIONAL\"}")
GROUP2_ID=$(node -e "console.log(JSON.parse(process.argv[1]).data.group.id)" "$CREATE2")
echo "GROUP2_ID=$GROUP2_ID"
join_group "$TOKEN_B2" "$GROUP2_ID"
join_group "$TOKEN_C2" "$GROUP2_ID"
curl -s -X POST "$API/groups/$GROUP2_ID/start" -H "Authorization: Bearer $TOKEN_A2" > /dev/null

USERID_C2=$(curl -s "$API/auth/me" -H "Authorization: Bearer $TOKEN_C2" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.user.id)")

PROPOSAL2=$(curl -s -X POST "$API/groups/$GROUP2_ID/governance/member-exit-proposals" -H "Authorization: Bearer $TOKEN_A2" -H "Content-Type: application/json" \
  -d "{\"targetUserId\":\"$USERID_C2\",\"reason\":\"Member is deceased.\"}")
PROPOSAL2_ID=$(node -e "console.log(JSON.parse(process.argv[1]).data.proposal.id)" "$PROPOSAL2")
echo "PROPOSAL2_ID=$PROPOSAL2_ID"

echo "== A2 and B2 vote REJECT (terminate group) =="
curl -s -X POST "$API/governance/proposals/$PROPOSAL2_ID/votes" -H "Authorization: Bearer $TOKEN_A2" -H "Content-Type: application/json" -d '{"vote":"REJECT"}' > /dev/null
VOTE2B=$(curl -s -X POST "$API/governance/proposals/$PROPOSAL2_ID/votes" -H "Authorization: Bearer $TOKEN_B2" -H "Content-Type: application/json" -d '{"vote":"REJECT"}')
echo "$VOTE2B"

echo "== Group detail: status should be CANCELLED =="
curl -s "$API/groups/$GROUP2_ID" -H "Authorization: Bearer $TOKEN_A2"
echo

echo "== DONE =="
