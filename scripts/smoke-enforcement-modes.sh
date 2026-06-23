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
    -d "{\"email\":\"$EMAIL\",\"phone\":\"$PHONE\",\"password\":\"Password123!\",\"firstName\":\"Enf\",\"lastName\":\"$LABEL\"}" > /dev/null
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
    -d "{\"firstName\":\"Enf\",\"lastName\":\"$LABEL\",\"dateOfBirth\":\"1990-01-01\",\"state\":\"Lagos\",\"lga\":\"Ikeja\",\"city\":\"Ikeja\",\"address\":\"1 Test Close\"}" > /dev/null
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
backdate_cycle() {
  local GROUP_ID=$1
  "$PSQL" -h localhost -U assist -d assist -t -c \
    "UPDATE \"ContributionCycle\" SET \"dueAt\" = now() - interval '1 hour' WHERE \"groupId\" = '$GROUP_ID' AND \"cycleNumber\" = 1;" > /dev/null
}

run_scenario() {
  local MODE=$1
  local TAG=$2
  echo "=========================================="
  echo "SCENARIO: $MODE enforcement"
  echo "=========================================="

  local TAGDIGIT=$([ "$TAG" = "strict" ] && echo 1 || echo 2)
  local EMAIL_A="enf-$TAG-a-$STAMP@assist.local"; local PHONE_A="+23480${TAGDIGIT}${SUFFIX}1"
  local EMAIL_B="enf-$TAG-b-$STAMP@assist.local"; local PHONE_B="+23480${TAGDIGIT}${SUFFIX}2"
  register_and_verify "$EMAIL_A" "$PHONE_A" "${TAG}A"
  register_and_verify "$EMAIL_B" "$PHONE_B" "${TAG}B"
  local TOKEN_A=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_A")")
  local TOKEN_B=$(node -e "console.log(JSON.parse(process.argv[1]).data.tokens.accessToken)" "$(login "$EMAIL_B")")
  create_wallet_and_verify "$TOKEN_A" "${TAG}A"
  create_wallet_and_verify "$TOKEN_B" "${TAG}B"

  local CREATE=$(curl -s -X POST "$API/groups" -H "Authorization: Bearer $TOKEN_A" -H "Content-Type: application/json" \
    -d "{\"name\":\"Enforcement $MODE $STAMP\",\"contributionAmount\":1000,\"contributionFrequency\":\"DAILY\",\"memberCap\":2,\"visibility\":\"PUBLIC\",\"collectionMethod\":\"WALLET\",\"adminFeeEnabled\":false,\"adminFeeAmount\":0,\"trustTier\":\"STANDARD\",\"enforcementMode\":\"$MODE\",\"payoutMethod\":\"ROTATIONAL\"}")
  local GROUP_ID=$(node -e "console.log(JSON.parse(process.argv[1]).data.group.id)" "$CREATE")
  echo "GROUP_ID=$GROUP_ID"
  join_group "$TOKEN_B" "$GROUP_ID"
  curl -s -X POST "$API/groups/$GROUP_ID/start" -H "Authorization: Bearer $TOKEN_A" > /dev/null

  echo "== Backdating cycle 1 dueAt to 1 hour ago (member B never pays) =="
  backdate_cycle "$GROUP_ID"

  echo "== First evaluate (should enter GRACE for LENIENT/STANDARD, or default immediately for STRICT) =="
  EVAL1=$(curl -s -X POST "$API/cycles/$(curl -s "$API/groups/$GROUP_ID/cycles" -H "Authorization: Bearer $TOKEN_A" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.cycles[0].id)")/evaluate" -H "Authorization: Bearer $TOKEN_A")
  echo "$EVAL1"
  echo
}

run_scenario "STRICT" "strict"
run_scenario "LENIENT" "lenient"

echo "== DONE =="
