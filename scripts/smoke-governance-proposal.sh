#!/usr/bin/env bash
set -euo pipefail

API="http://localhost:3007/api"
STAMP=$(date +%s)
SUFFIX=$(printf "%06d" $((STAMP % 1000000)))

EMAIL_A="gov-a-$STAMP@assist.local"
PHONE_A="+234800${SUFFIX}1"
EMAIL_B="gov-b-$STAMP@assist.local"
PHONE_B="+234800${SUFFIX}2"
EMAIL_C="gov-c-$STAMP@assist.local"
PHONE_C="+234800${SUFFIX}3"

register_and_verify() {
  local EMAIL=$1
  local PHONE=$2
  local LABEL=$3
  curl -s -X POST "$API/auth/register" -H "Content-Type: application/json" \
    -d "{\"email\":\"$EMAIL\",\"phone\":\"$PHONE\",\"password\":\"Password123!\",\"firstName\":\"Gov\",\"lastName\":\"$LABEL\"}" > /dev/null
  curl -s -X POST "$API/auth/verify-email" -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL\"}" > /dev/null
  curl -s -X POST "$API/auth/verify-phone" -H "Content-Type: application/json" -d "{\"phone\":\"$PHONE\"}" > /dev/null
}

echo "== Register and verify 3 members =="
register_and_verify "$EMAIL_A" "$PHONE_A" "A"
register_and_verify "$EMAIL_B" "$PHONE_B" "B"
register_and_verify "$EMAIL_C" "$PHONE_C" "C"

login() {
  curl -s -X POST "$API/auth/login" -H "Content-Type: application/json" -d "{\"email\":\"$1\",\"password\":\"Password123!\"}"
}
TOKEN_A=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_A")")
TOKEN_B=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_B")")
TOKEN_C=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_C")")
echo "tokens len: ${#TOKEN_A} ${#TOKEN_B} ${#TOKEN_C}"

userid() { curl -s "$API/auth/me" -H "Authorization: Bearer $1" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.user.id)"; }
USERID_A=$(userid "$TOKEN_A")
USERID_B=$(userid "$TOKEN_B")
USERID_C=$(userid "$TOKEN_C")
echo "userIds: A=$USERID_A B=$USERID_B C=$USERID_C"

create_wallet_and_verify() {
  local TOKEN=$1
  local LABEL=$2
  curl -s -X POST "$API/wallets/create" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d "{\"firstName\":\"Gov\",\"lastName\":\"$LABEL\",\"dateOfBirth\":\"1990-01-01\",\"state\":\"Lagos\",\"lga\":\"Ikeja\",\"city\":\"Ikeja\",\"address\":\"1 Test Close\"}" > /dev/null
  curl -s -X POST "$API/verifications/identity" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d "{\"nin\":\"12345678901\",\"bvn\":\"10987654321\",\"selfieReference\":\"ref-$LABEL-$STAMP\"}" > /dev/null
}
echo "== Wallet + identity for all members =="
create_wallet_and_verify "$TOKEN_A" "A"
create_wallet_and_verify "$TOKEN_B" "B"
create_wallet_and_verify "$TOKEN_C" "C"

echo "== Member A creates a 3-member group =="
CREATE_GROUP=$(curl -s -X POST "$API/groups" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" \
  -d "{\"name\":\"Governance Smoke $STAMP\",\"contributionAmount\":1000,\"contributionFrequency\":\"DAILY\",\"memberCap\":3,\"visibility\":\"PUBLIC\",\"collectionMethod\":\"WALLET\",\"adminFeeEnabled\":false,\"adminFeeAmount\":0,\"trustTier\":\"STANDARD\",\"enforcementMode\":\"LENIENT\",\"payoutMethod\":\"ROTATIONAL\"}")
GROUP_ID=$(node -e "console.log(JSON.parse(process.argv[1]).data.group.id)" "$CREATE_GROUP")
echo "GROUP_ID=$GROUP_ID"

join_group() {
  local TOKEN=$1
  curl -s -X POST "$API/groups/$GROUP_ID/join-consent" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d "{\"termsVersion\":\"v1.0\",\"adminFeeMode\":\"TOP_UP\"}" > /dev/null
  curl -s -X POST "$API/groups/$GROUP_ID/join" -H "Authorization: Bearer $TOKEN"
  echo
}
echo "== B and C join =="
join_group "$TOKEN_B"
join_group "$TOKEN_C"

echo "== A starts the group (assigns payoutOrder A,B,C) =="
curl -s -X POST "$API/groups/$GROUP_ID/start" -H "Authorization: Bearer $TOKEN_A"
echo

echo "== A (admin) proposes new payout order for remaining unpaid members: C, B (A already has cycle 1 locked) =="
PROPOSAL=$(curl -s -X POST "$API/groups/$GROUP_ID/governance/proposals" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" \
  -d "{\"proposedOrder\":[\"$USERID_C\",\"$USERID_B\"]}")
echo "$PROPOSAL"
PROPOSAL_ID=$(node -e "console.log(JSON.parse(process.argv[1]).data.proposal.id)" "$PROPOSAL")
echo "PROPOSAL_ID=$PROPOSAL_ID quorumRequired should be 2 (50%+1 of 3)"

echo "== Non-member cannot vote sanity check skipped; B and C vote APPROVE (quorum 2 reached -> early resolution) =="
VOTE_B=$(curl -s -X POST "$API/governance/proposals/$PROPOSAL_ID/votes" -H "Authorization: Bearer $TOKEN_B" -H "Content-Type: application/json" -d "{\"vote\":\"APPROVE\"}")
echo "$VOTE_B"
VOTE_C=$(curl -s -X POST "$API/governance/proposals/$PROPOSAL_ID/votes" -H "Authorization: Bearer $TOKEN_C" -H "Content-Type: application/json" -d "{\"vote\":\"APPROVE\"}")
echo "$VOTE_C"

echo "== Fetch resolved proposal =="
curl -s "$API/governance/proposals/$PROPOSAL_ID" -H "Authorization: Bearer $TOKEN_A"
echo

echo "== Pay/payout cycle 1 (recipient should still be A, since changes apply to future cycles only) =="
CYCLES=$(curl -s "$API/groups/$GROUP_ID/cycles" -H "Authorization: Bearer $TOKEN_A")
echo "$CYCLES"
CYCLE1_ID=$(node -e "console.log(JSON.parse(process.argv[1]).data.cycles[0].id)" "$CYCLES")
curl -s -X POST "$API/cycles/$CYCLE1_ID/contributions/pay" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" -d "{\"idempotencyKey\":\"gov-pay-a-$STAMP\"}" > /dev/null
curl -s -X POST "$API/cycles/$CYCLE1_ID/contributions/pay" -H "Authorization: Bearer $TOKEN_B" -H "Content-Type: application/json" -d "{\"idempotencyKey\":\"gov-pay-b-$STAMP\"}" > /dev/null
curl -s -X POST "$API/cycles/$CYCLE1_ID/contributions/pay" -H "Authorization: Bearer $TOKEN_C" -H "Content-Type: application/json" -d "{\"idempotencyKey\":\"gov-pay-c-$STAMP\"}" > /dev/null
PAYOUT1=$(curl -s -X POST "$API/cycles/$CYCLE1_ID/payouts/process" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" -d "{\"idempotencyKey\":\"gov-payout-1-$STAMP\"}")
echo "$PAYOUT1"

echo "== Cycle 2 recipient should now be C (new approved order) =="
echo "$PAYOUT1" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log('nextCycle.recipientName=', d.data.nextCycle && d.data.nextCycle.recipientName)"

echo "== DONE =="
