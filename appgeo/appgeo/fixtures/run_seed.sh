#!/bin/bash
# ============================================================
# Seed categories vào Frappe PostgreSQL database
# Đọc thông tin kết nối từ sites/<site>/site_config.json
# Usage: bash run_seed.sh [site_name]
# Example: bash run_seed.sh bimspace.localhost
# ============================================================

BENCH_DIR="$(cd "$(dirname "$0")/../../../.." && pwd)"   # /bimspace-bench
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
SITE="${1:-bimspace.localhost}"
SITE_CONFIG="$BENCH_DIR/sites/$SITE/site_config.json"

if [[ ! -f "$SITE_CONFIG" ]]; then
  echo "ERROR: Không tìm thấy $SITE_CONFIG"
  exit 1
fi

DB_HOST=$(python3 -c "import json; c=json.load(open('$SITE_CONFIG')); print(c.get('db_host','127.0.0.1'))")
DB_PORT=$(python3 -c "import json; c=json.load(open('$SITE_CONFIG')); print(c.get('db_port', 5432))")
DB_NAME=$(python3 -c "import json; c=json.load(open('$SITE_CONFIG')); print(c['db_name'])")
DB_USER=$(python3 -c "import json; c=json.load(open('$SITE_CONFIG')); print(c['db_user'])")
DB_PASS=$(python3 -c "import json; c=json.load(open('$SITE_CONFIG')); print(c['db_password'])")

echo "Site      : $SITE"
echo "DB Host   : $DB_HOST:$DB_PORT"
echo "DB Name   : $DB_NAME"
echo "DB User   : $DB_USER"
echo ""

export PGPASSWORD="$DB_PASS"

PGPASSWORD="$DB_PASS" psql \
  -h "$DB_HOST" \
  -p "$DB_PORT" \
  -U "$DB_USER" \
  -d "$DB_NAME" \
  --no-psqlrc \
  -P pager=off \
  -f "$SCRIPT_DIR/seed_categories.sql" \
  2>&1 | cat

echo ""
echo "Done."
