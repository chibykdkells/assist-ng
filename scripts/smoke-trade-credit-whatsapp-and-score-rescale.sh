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

S_EMAIL="twa-supplier-$STAMP@assist.local"; S_PHONE="+234818${SUFFIX}3"
B_EMAIL="twa-buyer-$STAMP@assist.local"; B_PHONE="+234818${SUFFIX}4"
S_TOKEN=$(register_login "$S_EMAIL" "$S_PHONE" "TWA" "Supplier")
B_TOKEN=$(register_login "$B_EMAIL" "$B_PHONE" "TWA" "Buyer")

DUE_AT=$(node -e "console.log(new Date(Date.now()+7*24*60*60*1000).toISOString())")

echo "== Propose trade credit WITH buyerPhone + WhatsApp opt-in =="
PROPOSAL=$(curl -s -X POST "$API/trade-credit" -H "Authorization: Bearer $S_TOKEN" -H "Content-Type: application/json" \
  -d "{\"buyerEmail\":\"$B_EMAIL\",\"goodsDescription\":\"100 bags of fertilizer\",\"creditAmount\":4000,\"dueAt\":\"$DUE_AT\",\"buyerPhone\":\"$B_PHONE\",\"buyerWhatsappOptIn\":true}")
echo "$PROPOSAL"
echo

echo "== Buyer's notifications should include the exact WhatsApp invite message =="
curl -s "$API/notifications" -H "Authorization: Bearer $B_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.notifications.find(n=>n.title==='Trade credit agreement invitation').body)"
echo

echo "== A second proposal WITHOUT opt-in should NOT send a duplicate =="
curl -s -X POST "$API/trade-credit" -H "Authorization: Bearer $S_TOKEN" -H "Content-Type: application/json" \
  -d "{\"buyerEmail\":\"$B_EMAIL\",\"goodsDescription\":\"50 bags of cement\",\"creditAmount\":1000,\"dueAt\":\"$DUE_AT\"}" > /dev/null
echo "WhatsApp invitation count (should still be exactly 1):"
curl -s "$API/notifications" -H "Authorization: Bearer $B_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.notifications.filter(n=>n.title==='Trade credit agreement invitation').length)"
echo

echo "== Buyer's ATS score should be on the new 0-100 scale (fresh user, no events => 50) =="
curl -s "$API/users/me/assist-score" -H "Authorization: Bearer $B_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(JSON.stringify(d.data.score))"

echo "== DONE =="
