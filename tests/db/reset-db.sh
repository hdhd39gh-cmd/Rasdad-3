#!/usr/bin/env bash
# إعادة إنشاء قاعدة اختبار من الصفر وتطبيق المحاكاة ثم كل migrations مرتين (للتأكد من قابلية إعادة التشغيل)
set -euo pipefail
export PGOPTIONS="-c client_min_messages=warning"
: "${TEST_DATABASE_URL:?ضعي TEST_DATABASE_URL مثل postgres://postgres@localhost:54329/sap_test}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
ADMIN_URL="${TEST_DATABASE_URL%/*}/postgres"
DB_NAME="${TEST_DATABASE_URL##*/}"
psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -q -c "drop database if exists \"$DB_NAME\" with (force)" -c "create database \"$DB_NAME\""
psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -q -f "$ROOT/tests/db/supabase-stub.sql"
for pass in 1 2; do
  for f in "$ROOT"/supabase/migrations/*.sql; do
    psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -q -f "$f" >/dev/null
  done
  echo "migrations pass $pass: ok"
done
