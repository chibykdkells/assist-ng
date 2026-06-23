#!/usr/bin/env bash
set -euo pipefail

API="http://localhost:3007/api"
PSQL="/c/Program Files/PostgreSQL/15/bin/psql.exe"
export PGPASSWORD="assist"
STAMP=$(date +%s)
SUFFIX=$(printf "%06d" $((STAMP % 1000000)))

register_and_verify() {
  local EMAIL=$1
  local PHONE=$2
  local LABEL=$3
  curl -s -X POST "$API/auth/register" -H "Content-Type: application/json" \
    -d "{\"email\":\"$EMAIL\",\"phone\":\"$PHONE\",\"password\":\"Password123!\",\"firstName\":\"Pom\",\"lastName\":\"$LABEL\"}" > /dev/null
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
    -d "{\"firstName\":\"Pom\",\"lastName\":\"$LABEL\",\"dateOfBirth\":\"1990-01-01\",\"state\":\"Lagos\",\"lga\":\"Ikeja\",\"city\":\"Ikeja\",\"address\":\"1 Test Close\"}" > /dev/null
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

setup_three_members() {
  local TAGDIGIT=$1
  local TAG=$2
  local EMAIL_A="pom-$TAG-a-$STAMP@assist.local"; local PHONE_A="+23480${TAGDIGIT}${SUFFIX}1"
  local EMAIL_B="pom-$TAG-b-$STAMP@assist.local"; local PHONE_B="+23480${TAGDIGIT}${SUFFIX}2"
  local EMAIL_C="pom-$TAG-c-$STAMP@assist.local"; local PHONE_C="+23480${TAGDIGIT}${SUFFIX}3"
  register_and_verify "$EMAIL_A" "$PHONE_A" "${TAG}A" >&2
  register_and_verify "$EMAIL_B" "$PHONE_B" "${TAG}B" >&2
  register_and_verify "$EMAIL_C" "$PHONE_C" "${TAG}C" >&2
  TOKEN_A=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_A")")
  TOKEN_B=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_B")")
  TOKEN_C=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_C")")
  create_wallet_and_verify "$TOKEN_A" "${TAG}A" >&2
  create_wallet_and_verify "$TOKEN_B" "${TAG}B" >&2
  create_wallet_and_verify "$TOKEN_C" "${TAG}C" >&2
}

echo "=========================================="
echo "SCENARIO 1: RANDOM_DRAW payout order"
echo "=========================================="
setup_three_members 1 random
CREATE=$(curl -s -X POST "$API/groups" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" \
  -d "{\"name\":\"Random Draw $STAMP\",\"contributionAmount\":1000,\"contributionFrequency\":\"DAILY\",\"memberCap\":3,\"visibility\":\"PUBLIC\",\"collectionMethod\":\"WALLET\",\"adminFeeEnabled\":false,\"adminFeeAmount\":0,\"trustTier\":\"STANDARD\",\"enforcementMode\":\"LENIENT\",\"payoutMethod\":\"ROTATIONAL\",\"payoutOrderMethod\":\"RANDOM_DRAW\"}")
GROUP_ID=$(node -e "console.log(JSON.parse(process.argv[1]).data.group.id)" "$CREATE")
join_group "$TOKEN_B" "$GROUP_ID"
join_group "$TOKEN_C" "$GROUP_ID"
curl -s -X POST "$API/groups/$GROUP_ID/start" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" -d '{}' > /dev/null
echo "Recipient of cycle 1 (should be A, B, or C in some order, not necessarily join order A):"
curl -s "$API/groups/$GROUP_ID/cycles" -H "Authorization: Bearer $TOKEN_A" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.cycles[0].recipientName)"

echo ""
echo "=========================================="
echo "SCENARIO 2: ADMIN_ASSIGNED payout order"
echo "=========================================="
setup_three_members 2 adminassigned
USERID_A=$(curl -s "$API/auth/me" -H "Authorization: Bearer $TOKEN_A" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.user.id)")
USERID_B=$(curl -s "$API/auth/me" -H "Authorization: Bearer $TOKEN_B" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.user.id)")
USERID_C=$(curl -s "$API/auth/me" -H "Authorization: Bearer $TOKEN_C" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.user.id)")
CREATE=$(curl -s -X POST "$API/groups" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" \
  -d "{\"name\":\"Admin Assigned $STAMP\",\"contributionAmount\":1000,\"contributionFrequency\":\"DAILY\",\"memberCap\":3,\"visibility\":\"PUBLIC\",\"collectionMethod\":\"WALLET\",\"adminFeeEnabled\":false,\"adminFeeAmount\":0,\"trustTier\":\"STANDARD\",\"enforcementMode\":\"LENIENT\",\"payoutMethod\":\"ROTATIONAL\",\"payoutOrderMethod\":\"ADMIN_ASSIGNED\"}")
GROUP_ID=$(node -e "console.log(JSON.parse(process.argv[1]).data.group.id)" "$CREATE")
join_group "$TOKEN_B" "$GROUP_ID"
join_group "$TOKEN_C" "$GROUP_ID"
echo "-- Starting without payoutOrder should fail --"
curl -s -X POST "$API/groups/$GROUP_ID/start" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" -d '{}'
echo
echo "-- Starting with explicit order C, A, B --"
curl -s -X POST "$API/groups/$GROUP_ID/start" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" \
  -d "{\"payoutOrder\":[\"$USERID_C\",\"$USERID_A\",\"$USERID_B\"]}" > /dev/null
echo "Recipient of cycle 1 (should be C):"
curl -s "$API/groups/$GROUP_ID/cycles" -H "Authorization: Bearer $TOKEN_A" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.cycles[0].recipientName)"

echo ""
echo "=========================================="
echo "SCENARIO 3: VOTING_BASED pre-start vote"
echo "=========================================="
setup_three_members 3 voting
USERID_A=$(curl -s "$API/auth/me" -H "Authorization: Bearer $TOKEN_A" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.user.id)")
USERID_B=$(curl -s "$API/auth/me" -H "Authorization: Bearer $TOKEN_B" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.user.id)")
USERID_C=$(curl -s "$API/auth/me" -H "Authorization: Bearer $TOKEN_C" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.user.id)")
CREATE=$(curl -s -X POST "$API/groups" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" \
  -d "{\"name\":\"Voting Based $STAMP\",\"contributionAmount\":1000,\"contributionFrequency\":\"DAILY\",\"memberCap\":3,\"visibility\":\"PUBLIC\",\"collectionMethod\":\"WALLET\",\"adminFeeEnabled\":false,\"adminFeeAmount\":0,\"trustTier\":\"STANDARD\",\"enforcementMode\":\"LENIENT\",\"payoutMethod\":\"ROTATIONAL\",\"payoutOrderMethod\":\"VOTING_BASED\"}")
GROUP_ID=$(node -e "console.log(JSON.parse(process.argv[1]).data.group.id)" "$CREATE")
join_group "$TOKEN_B" "$GROUP_ID"
join_group "$TOKEN_C" "$GROUP_ID"
echo "-- Starting before any vote should fail --"
curl -s -X POST "$API/groups/$GROUP_ID/start" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" -d '{}'
echo
echo "-- Admin opens a pre-start vote for order B, C, A (group still OPEN) --"
PROPOSAL=$(curl -s -X POST "$API/groups/$GROUP_ID/governance/proposals" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" \
  -d "{\"proposedOrder\":[\"$USERID_B\",\"$USERID_C\",\"$USERID_A\"]}")
echo "$PROPOSAL"
PROPOSAL_ID=$(node -e "console.log(JSON.parse(process.argv[1]).data.proposal.id)" "$PROPOSAL")
echo "-- B and C approve (2/3 quorum) --"
curl -s -X POST "$API/governance/proposals/$PROPOSAL_ID/votes" -H "Authorization: Bearer $TOKEN_B" -H "Content-Type: application/json" -d '{"vote":"APPROVE"}' > /dev/null
curl -s -X POST "$API/governance/proposals/$PROPOSAL_ID/votes" -H "Authorization: Bearer $TOKEN_C" -H "Content-Type: application/json" -d '{"vote":"APPROVE"}'
echo
echo "-- Now starting should succeed and use the approved order --"
curl -s -X POST "$API/groups/$GROUP_ID/start" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" -d '{}' > /dev/null
echo "Recipient of cycle 1 (should be B):"
curl -s "$API/groups/$GROUP_ID/cycles" -H "Authorization: Bearer $TOKEN_A" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.cycles[0].recipientName)"

echo ""
echo "=========================================="
echo "SCENARIO 4: STANDARD-mode late fee during GRACE"
echo "=========================================="
setup_three_members 4 latefee
CREATE=$(curl -s -X POST "$API/groups" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" \
  -d "{\"name\":\"Late Fee $STAMP\",\"contributionAmount\":1000,\"contributionFrequency\":\"DAILY\",\"memberCap\":2,\"visibility\":\"PUBLIC\",\"collectionMethod\":\"WALLET\",\"adminFeeEnabled\":false,\"adminFeeAmount\":0,\"trustTier\":\"STANDARD\",\"enforcementMode\":\"STANDARD\",\"payoutMethod\":\"ROTATIONAL\"}")
GROUP_ID=$(node -e "console.log(JSON.parse(process.argv[1]).data.group.id)" "$CREATE")
join_group "$TOKEN_B" "$GROUP_ID"
curl -s -X POST "$API/groups/$GROUP_ID/start" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" -d '{}' > /dev/null
CYCLE_ID=$(curl -s "$API/groups/$GROUP_ID/cycles" -H "Authorization: Bearer $TOKEN_A" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.cycles[0].id)")
echo "CYCLE_ID=$CYCLE_ID"
echo "-- Backdating dueAt to 1 hour ago and evaluating (should enter GRACE) --"
"$PSQL" -h localhost -U assist -d assist -t -c "UPDATE \"ContributionCycle\" SET \"dueAt\" = now() - interval '1 hour' WHERE id = '$CYCLE_ID';" > /dev/null
curl -s -X POST "$API/cycles/$CYCLE_ID/evaluate" -H "Authorization: Bearer $TOKEN_A" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.cycle.state)"
echo "-- Member B pays during GRACE (should include NGN 100 late fee) --"
PAY=$(curl -s -X POST "$API/cycles/$CYCLE_ID/contributions/pay" -H "Authorization: Bearer $TOKEN_B" -H "Content-Type: application/json" -d "{\"idempotencyKey\":\"latefee-$STAMP\"}")
echo "$PAY" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log('payment.amount=', d.data.payment.amount, 'payment.lateFeeAmount=', d.data.payment.lateFeeAmount, 'cycle.lateFeeTotalAmount=', d.data.cycle.lateFeeTotalAmount)"

echo ""
echo "== DONE =="
