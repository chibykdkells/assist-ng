#!/usr/bin/env bash
set -euo pipefail

API="http://localhost:3007/api"
STAMP=$(date +%s)
SUFFIX=$(printf "%06d" $((STAMP % 1000000)))

login() {
  curl -s -X POST "$API/auth/login" -H "Content-Type: application/json" \
    -d "{\"email\":\"$1\",\"password\":\"$2\"}" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.tokens.accessToken)"
}

register() {
  local EMAIL="$1" PHONE="$2" FIRST="$3" LAST="$4"
  curl -s -X POST "$API/auth/register" -H "Content-Type: application/json" \
    -d "{\"email\":\"$EMAIL\",\"phone\":\"$PHONE\",\"password\":\"Password123!\",\"firstName\":\"$FIRST\",\"lastName\":\"$LAST\"}" > /dev/null
  curl -s -X POST "$API/auth/verify-email" -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL\"}" > /dev/null
  curl -s -X POST "$API/auth/verify-phone" -H "Content-Type: application/json" -d "{\"phone\":\"$PHONE\"}" > /dev/null
}

CREATOR_EMAIL="coop-creator-$STAMP@assist.local"; CREATOR_PHONE="+234815${SUFFIX}1"
INVITEE_EMAIL="coop-invitee-$STAMP@assist.local"; INVITEE_PHONE="+234815${SUFFIX}2"

register "$CREATOR_EMAIL" "$CREATOR_PHONE" "Coop" "Creator"
register "$INVITEE_EMAIL" "$INVITEE_PHONE" "Coop" "Invitee"

CREATOR_TOKEN=$(login "$CREATOR_EMAIL" "Password123!")
INVITEE_TOKEN=$(login "$INVITEE_EMAIL" "Password123!")
ADMIN_TOKEN=$(login "admin@assist.local" "Password123!")

echo "== Create cooperative missing legal fields: should fail validation =="
curl -s -X POST "$API/cooperatives" -H "Authorization: Bearer $CREATOR_TOKEN" -H "Content-Type: application/json" \
  -d "{\"name\":\"Test Coop $STAMP\"}"
echo

echo "== Create cooperative with full legal info: should succeed as PENDING_VERIFICATION =="
CREATE_RESPONSE=$(curl -s -X POST "$API/cooperatives" -H "Authorization: Bearer $CREATOR_TOKEN" -H "Content-Type: application/json" \
  -d "{\"name\":\"Test Coop $STAMP\",\"legalName\":\"Test Cooperative Society Limited\",\"registrationNumber\":\"REG-$STAMP\",\"tin\":\"TIN-$STAMP\",\"registrationCertificateReference\":\"mock-cert-$STAMP\"}")
echo "$CREATE_RESPONSE"
COOP_ID=$(echo "$CREATE_RESPONSE" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.cooperative.id)")
echo "cooperativeId=$COOP_ID"
echo

echo "== Duplicate registration number: should be rejected =="
curl -s -X POST "$API/cooperatives" -H "Authorization: Bearer $CREATOR_TOKEN" -H "Content-Type: application/json" \
  -d "{\"name\":\"Another Coop\",\"legalName\":\"Another Cooperative\",\"registrationNumber\":\"REG-$STAMP\",\"tin\":\"TIN-other\",\"registrationCertificateReference\":\"mock-cert-other\"}"
echo

echo "== Invite existing user (invitation flow): should succeed =="
curl -s -X POST "$API/cooperatives/$COOP_ID/invitations" -H "Authorization: Bearer $CREATOR_TOKEN" -H "Content-Type: application/json" \
  -d "{\"email\":\"$INVITEE_EMAIL\",\"message\":\"Join us!\"}"
echo

echo "== Invitee lists their pending invitations =="
curl -s "$API/cooperatives/invitations/mine" -H "Authorization: Bearer $INVITEE_TOKEN"
echo

INVITATION_ID=$(curl -s "$API/cooperatives/invitations/mine" -H "Authorization: Bearer $INVITEE_TOKEN" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.invitations[0].id)")

echo "== Invitee accepts the invitation =="
curl -s -X POST "$API/cooperatives/invitations/$INVITATION_ID/respond" -H "Authorization: Bearer $INVITEE_TOKEN" -H "Content-Type: application/json" \
  -d '{"status":"ACCEPTED"}'
echo

echo "== Bulk-add members: one new account, one duplicate of invitee (already member) =="
BULK_EMAIL="coop-bulk-$STAMP@assist.local"
curl -s -X POST "$API/cooperatives/$COOP_ID/members/bulk" -H "Authorization: Bearer $CREATOR_TOKEN" -H "Content-Type: application/json" \
  -d "{\"members\":[{\"email\":\"$BULK_EMAIL\",\"firstName\":\"Bulk\",\"lastName\":\"User\",\"phone\":\"+234815${SUFFIX}3\"},{\"email\":\"$INVITEE_EMAIL\",\"firstName\":\"Coop\",\"lastName\":\"Invitee\",\"phone\":\"$INVITEE_PHONE\"}]}"
echo

echo "== Non-admin platform user tries to verify: should be forbidden by role guard =="
curl -s -X POST "$API/admin/cooperatives/$COOP_ID/verify" -H "Authorization: Bearer $CREATOR_TOKEN"
echo

echo "== Platform admin lists pending verification =="
curl -s "$API/admin/cooperatives/pending-verification" -H "Authorization: Bearer $ADMIN_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.cooperatives.map(c=>c.name+':'+c.verificationStatus))"
echo

echo "== Platform admin verifies the cooperative =="
curl -s -X POST "$API/admin/cooperatives/$COOP_ID/verify" -H "Authorization: Bearer $ADMIN_TOKEN"
echo

echo "== Verifying again: should conflict (already verified) =="
curl -s -X POST "$API/admin/cooperatives/$COOP_ID/verify" -H "Authorization: Bearer $ADMIN_TOKEN"
echo

echo "== Cooperative admin views per-cooperative scoped audit log =="
curl -s "$API/cooperatives/$COOP_ID/audit-logs" -H "Authorization: Bearer $CREATOR_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.auditLogs.map(l=>l.action))"

echo "== DONE =="
