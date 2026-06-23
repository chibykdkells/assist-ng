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

L_EMAIL="wa-lender-$STAMP@assist.local"; L_PHONE="+234818${SUFFIX}1"
B_EMAIL="wa-borrower-$STAMP@assist.local"; B_PHONE="+234818${SUFFIX}2"
L_TOKEN=$(register_login "$L_EMAIL" "$L_PHONE" "WA" "Lender")
B_TOKEN=$(register_login "$B_EMAIL" "$B_PHONE" "WA" "Borrower")

DUE_AT=$(node -e "console.log(new Date(Date.now()+7*24*60*60*1000).toISOString())")

echo "== Propose WITH borrowerPhone + WhatsApp opt-in: should send an invite =="
PROPOSAL=$(curl -s -X POST "$API/p2p-agreements" -H "Authorization: Bearer $L_TOKEN" -H "Content-Type: application/json" \
  -d "{\"borrowerEmail\":\"$B_EMAIL\",\"principalAmount\":3000,\"dueAt\":\"$DUE_AT\",\"borrowerPhone\":\"$B_PHONE\",\"borrowerWhatsappOptIn\":true}")
echo "$PROPOSAL"
echo

echo "== Borrower's notifications should include the exact WhatsApp invite message =="
curl -s "$API/notifications" -H "Authorization: Bearer $B_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.notifications.find(n=>n.title==='Loan agreement invitation').body)"
echo

echo "== Propose WITHOUT WhatsApp opt-in: should NOT send a second invite =="
curl -s -X POST "$API/p2p-agreements" -H "Authorization: Bearer $L_TOKEN" -H "Content-Type: application/json" \
  -d "{\"borrowerEmail\":\"$B_EMAIL\",\"principalAmount\":1000,\"dueAt\":\"$DUE_AT\"}" > /dev/null
echo "WhatsApp invitation count (should still be exactly 1):"
curl -s "$API/notifications" -H "Authorization: Bearer $B_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.notifications.filter(n=>n.title==='Loan agreement invitation').length)"

echo "== DONE =="
