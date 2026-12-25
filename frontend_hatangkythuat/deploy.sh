#!/bin/bash
# deploy.sh -- Build standalone, copy sang /home/build, restart PM2
set -e

MONOREPO_DIR="/home/bimspace/frontend_hatangkythuat"
BUILD_BASE="/home/build"
export NODE_OPTIONS="--max-old-space-size=1536"

GREEN='\033[0;32m'; RED='\033[0;31m'; YELLOW='\033[1;33m'; CYAN='\033[0;36m'; NC='\033[0m'
info()    { echo -e "${CYAN}[INFO]${NC}  $1"; }
ok()      { echo -e "${GREEN}[ OK ]${NC}  $1"; }
err()     { echo -e "${RED}[ERR ]${NC}  $1"; }
section() { echo -e "\n${YELLOW}======================================${NC}"; echo -e "${YELLOW}  $1${NC}"; echo -e "${YELLOW}======================================${NC}"; }

declare -A PM2_NAME=(
  ["geo-drainage-web"]="geodrainage"
  ["geo-lights-web"]="geolights"
  ["geo-tree-web"]="geotree"
)
declare -A PM2_PORT=(
  ["geo-drainage-web"]="4003"
  ["geo-lights-web"]="4005"
  ["geo-tree-web"]="4002"
)

# Neu truyen tham so thi chi chay app do, khong thi chay tat ca
if [ -n "$1" ]; then
  APPS=("$1")
else
  APPS=("geo-drainage-web" "geo-lights-web" "geo-tree-web")
fi
FAILED=()

for APP in "${APPS[@]}"; do
  APP_DIR="$MONOREPO_DIR/apps/$APP"
  DEST="$BUILD_BASE/$APP"
  PM2="${PM2_NAME[$APP]}"
  PORT="${PM2_PORT[$APP]}"

  # -- 1. BUILD --
  section "BUILD: $APP"
  info "Dang chay next build (standalone) ..."
  if ( cd "$APP_DIR" && npm run build ); then
    ok "Build $APP thanh cong"
  else
    err "Build $APP that bai -- bo qua"
    FAILED+=("$APP")
    continue
  fi

  # -- 2. COPY standalone output --
  section "COPY: $APP --> $DEST"
  info "Xoa thu muc dich cu ..."
  rm -rf "$DEST"

  info "Copy .next/standalone ..."
  cp -r "$APP_DIR/.next/standalone" "$DEST"

  info "Copy .next/static ..."
  cp -r "$APP_DIR/.next/static" "$DEST/.next/static"

  info "Copy public/ ..."
  [ -d "$APP_DIR/public" ] && cp -r "$APP_DIR/public" "$DEST/public"

  info "Copy .env.production ..."
  [ -f "$APP_DIR/.env.production" ] && cp "$APP_DIR/.env.production" "$DEST/.env.production"

  ok "Copy xong --> $DEST"

  # -- 3. PM2 RESTART --
  section "PM2: $PM2 (PORT=$PORT)"
  pm2 delete "$PM2" 2>/dev/null || true
  PORT="$PORT" FRAPPE_URL="http://127.0.0.1:8000" pm2 start node --name "$PM2" --cwd "$DEST" -- server.js
  pm2 save
  ok "PM2 '$PM2' da start tu $DEST tren port $PORT"
done

# -- TOM TAT --
echo ""
section "KET QUA"
for APP in "${APPS[@]}"; do
  DEST="$BUILD_BASE/$APP"
  PM2="${PM2_NAME[$APP]}"
  if [[ " ${FAILED[*]} " == *"$APP"* ]]; then
    echo -e "  ${RED}x${NC} $APP"
  else
    SIZE=$(du -sh "$DEST" 2>/dev/null | cut -f1 || echo "?")
    STATUS=$(pm2 jlist 2>/dev/null | python3 -c \
      "import sys,json; p=[x for x in json.load(sys.stdin) if x['name']=='$PM2']; print(p[0]['pm2_env']['status'] if p else 'unknown')" 2>/dev/null || echo "unknown")
    echo -e "  ${GREEN}v${NC} $APP --> $DEST ($SIZE) | PM2 $PM2: $STATUS"
  fi
done

if [ ${#FAILED[@]} -gt 0 ]; then
  echo ""; err "Cac app bi loi: ${FAILED[*]}"; exit 1
fi
