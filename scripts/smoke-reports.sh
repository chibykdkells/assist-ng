#!/usr/bin/env bash
set -euo pipefail

API="http://localhost:3007/api"
STAMP=$(date +%s)
SUFFIX=$(printf "%06d" $((STAMP % 1000000)))

EMAIL="reporter-$STAMP@assist.local"; PHONE="+234817${SUFFIX}1"
curl -s -X POST "$API/auth/register" -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"phone\":\"$PHONE\",\"password\":\"Password123!\",\"firstName\":\"Reporter\",\"lastName\":\"User\"}" > /dev/null
curl -s -X POST "$API/auth/verify-email" -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL\"}" > /dev/null
curl -s -X POST "$API/auth/verify-phone" -H "Content-Type: application/json" -d "{\"phone\":\"$PHONE\"}" > /dev/null
TOKEN=$(curl -s -X POST "$API/auth/login" -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL\",\"password\":\"Password123!\"}" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.tokens.accessToken)")
ADMIN_TOKEN=$(curl -s -X POST "$API/auth/login" -H "Content-Type: application/json" -d '{"email":"admin@assist.local","password":"Password123!"}' | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.tokens.accessToken)")

echo "== File a report with too-short description: should fail validation =="
curl -s -X POST "$API/reports" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"category":"FRAUD","description":"short"}'
echo

echo "== File a valid report =="
REPORT=$(curl -s -X POST "$API/reports" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"category\":\"PAYMENT_DISPUTE\",\"targetType\":\"Group\",\"targetId\":\"some-group-id\",\"description\":\"My contribution was deducted twice for the same cycle.\"}")
echo "$REPORT"
REPORT_ID=$(echo "$REPORT" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.report.id)")
echo

echo "== Reporter lists their own reports =="
curl -s "$API/reports/mine" -H "Authorization: Bearer $TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.reports.map(r=>r.category+':'+r.status))"
echo

echo "== Non-admin tries to list admin reports queue: should be forbidden =="
curl -s "$API/admin/reports" -H "Authorization: Bearer $TOKEN"
echo

echo "== Platform admin lists open reports =="
curl -s "$API/admin/reports?status=OPEN" -H "Authorization: Bearer $ADMIN_TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.reports.map(r=>r.id+':'+r.status+':'+r.reporterName))"
echo

echo "== Platform admin assigns the report to self =="
curl -s -X POST "$API/admin/reports/$REPORT_ID/assign" -H "Authorization: Bearer $ADMIN_TOKEN"
echo

echo "== Assigning again: should conflict (no longer OPEN) =="
curl -s -X POST "$API/admin/reports/$REPORT_ID/assign" -H "Authorization: Bearer $ADMIN_TOKEN"
echo

echo "== Platform admin resolves the report =="
curl -s -X POST "$API/admin/reports/$REPORT_ID/resolve" -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"status":"RESOLVED","resolutionNotes":"Refunded the duplicate deduction to the wallet."}'
echo

echo "== Resolving again: should conflict (already closed) =="
curl -s -X POST "$API/admin/reports/$REPORT_ID/resolve" -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"status":"RESOLVED","resolutionNotes":"duplicate attempt"}'
echo

echo "== Reporter sees the resolved status and notification =="
curl -s "$API/reports/mine" -H "Authorization: Bearer $TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.reports.map(r=>r.status+':'+r.resolutionNotes))"
curl -s "$API/notifications" -H "Authorization: Bearer $TOKEN" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.data.notifications.map(n=>n.title))"

echo "== DONE =="
