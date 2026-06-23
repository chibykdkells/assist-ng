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

A_EMAIL="coop-gov-a-$STAMP@assist.local"; A_PHONE="+234818${SUFFIX}1"
B_EMAIL="coop-gov-b-$STAMP@assist.local"; B_PHONE="+234818${SUFFIX}2"
C_EMAIL="coop-gov-c-$STAMP@assist.local"; C_PHONE="+234818${SUFFIX}3"
A_TOKEN=$(register_login "$A_EMAIL" "$A_PHONE" "Coop" "AdminA")
B_TOKEN=$(register_login "$B_EMAIL" "$B_PHONE" "Coop" "MemberB")
C_TOKEN=$(register_login "$C_EMAIL" "$C_PHONE" "Coop" "MemberC")

COOP=$(curl -s -X POST "$API/cooperatives" -H "Authorization: Bearer $A_TOKEN" -H "Content-Type: application/json" \
  -d "{\"name\":\"Gov Test Coop $STAMP\",\"legalName\":\"Gov Test Cooperative Ltd\",\"registrationNumber\":\"REG-GOV-$STAMP\",\"tin\":\"TIN-GOV-$STAMP\",\"registrationCertificateReference\":\"mock-cert-gov\"}")
COOP_ID=$(echo "$COOP" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.cooperative.id)")
echo "cooperative=$COOP_ID"

curl -s -X POST "$API/cooperatives/$COOP_ID/members" -H "Authorization: Bearer $A_TOKEN" -H "Content-Type: application/json" -d "{\"email\":\"$B_EMAIL\"}" > /dev/null
curl -s -X POST "$API/cooperatives/$COOP_ID/members" -H "Authorization: Bearer $A_TOKEN" -H "Content-Type: application/json" -d "{\"email\":\"$C_EMAIL\"}" > /dev/null

B_MEMBER_ID=$(curl -s "$API/cooperatives/$COOP_ID" -H "Authorization: Bearer $A_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.cooperative.members.find(m=>m.name.includes('MemberB')).id)")
echo "B member id=$B_MEMBER_ID"

echo "== A (sole admin) proposes demoting itself' peer... but B is not admin yet, so try demoting B (not admin): should fail =="
curl -s -X POST "$API/cooperatives/$COOP_ID/governance/demote" -H "Authorization: Bearer $A_TOKEN" -H "Content-Type: application/json" \
  -d "{\"targetMemberId\":\"$B_MEMBER_ID\",\"reason\":\"testing demotion of a non-admin\"}"
echo

echo "== A promotes B to admin directly (no vote needed) =="
curl -s -X POST "$API/cooperatives/$COOP_ID/members/$B_MEMBER_ID/promote" -H "Authorization: Bearer $A_TOKEN"
echo

echo "== B (non-admin... now admin) tries to promote again: should conflict (already admin) =="
curl -s -X POST "$API/cooperatives/$COOP_ID/members/$B_MEMBER_ID/promote" -H "Authorization: Bearer $A_TOKEN"
echo

A_MEMBER_ID=$(curl -s "$API/cooperatives/$COOP_ID" -H "Authorization: Bearer $A_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.cooperative.members.find(m=>m.name.includes('AdminA')).id)")
echo "A member id=$A_MEMBER_ID"

echo "== C (a regular member, not admin) tries to propose demoting A: should be forbidden =="
curl -s -X POST "$API/cooperatives/$COOP_ID/governance/demote" -H "Authorization: Bearer $C_TOKEN" -H "Content-Type: application/json" \
  -d "{\"targetMemberId\":\"$A_MEMBER_ID\",\"reason\":\"member cannot propose this\"}"
echo

echo "== B (now admin, 2 admins exist) proposes demoting A =="
PROPOSAL=$(curl -s -X POST "$API/cooperatives/$COOP_ID/governance/demote" -H "Authorization: Bearer $B_TOKEN" -H "Content-Type: application/json" \
  -d "{\"targetMemberId\":\"$A_MEMBER_ID\",\"reason\":\"testing the demotion governance flow end to end\"}")
echo "$PROPOSAL"
PROPOSAL_ID=$(echo "$PROPOSAL" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.proposal.id)")
echo

echo "== B votes APPROVE (quorum=2, only B and A are admins, B's own vote alone isn't enough: quorumRequired should be 2) =="
curl -s -X POST "$API/cooperatives/proposals/$PROPOSAL_ID/vote" -H "Authorization: Bearer $B_TOKEN" -H "Content-Type: application/json" -d '{"vote":"APPROVE"}'
echo

echo "== C (not an admin) tries to vote: should be forbidden =="
curl -s -X POST "$API/cooperatives/proposals/$PROPOSAL_ID/vote" -H "Authorization: Bearer $C_TOKEN" -H "Content-Type: application/json" -d '{"vote":"APPROVE"}'
echo

echo "== A (the target, but A is still an admin until resolved) votes REJECT on their own demotion =="
curl -s -X POST "$API/cooperatives/proposals/$PROPOSAL_ID/vote" -H "Authorization: Bearer $A_TOKEN" -H "Content-Type: application/json" -d '{"vote":"REJECT"}'
echo

echo "== Final proposal state should be REJECTED (1 approve, 1 reject, quorum=2 unreachable) =="
curl -s "$API/cooperatives/$COOP_ID/governance/proposals" -H "Authorization: Bearer $A_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.proposals.map(p=>p.type+':'+p.state+':approve='+p.approveCount+':reject='+p.rejectCount))"

echo "== A is confirmed still an admin (demotion rejected) =="
curl -s "$API/cooperatives/$COOP_ID" -H "Authorization: Bearer $A_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.cooperative.members.map(m=>m.name+':'+m.role))"

echo "== DONE =="
