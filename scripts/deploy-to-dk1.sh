#!/bin/bash
set -euo pipefail

# Deploy superblogs to dk1 using pre-built image
# Usage: ./scripts/deploy-to-dk1.sh

DK1_HOST="dk1"
DK1_APP_DIR="/opt/superblogs"
REGISTRY="ghcr.io"
REPO="javimosch/superblogs"

echo "=== Deploying Superblogs to dk1 ==="
echo ""

cd "$(dirname "$0")/.."

echo "[1/5] Ensuring .env.deploy is ready..."
if [[ ! -f .env.deploy ]]; then
    echo "    ✗ .env.deploy not found. Create it first."
    exit 1
fi
if grep -q "CHANGE_ME" .env.deploy; then
    echo "    ⚠ WARNING: .env.deploy contains placeholder secrets. Update them before deploying."
    read -p "    Continue anyway? (y/N) " -n 1 -r
    echo
    [[ $REPLY =~ ^[Yy]$ ]] || exit 1
fi

echo ""
echo "[2/5] Copying deployment files to dk1..."
ssh "${DK1_HOST}" "mkdir -p ${DK1_APP_DIR}"
rsync -avz --progress \
    docker-compose.yml \
    .env.deploy \
    "${DK1_HOST}:${DK1_APP_DIR}/"

echo ""
echo "[3/5] Pulling latest image on dk1..."
ssh "${DK1_HOST}" "cd ${DK1_APP_DIR} && docker-compose pull"

echo ""
echo "[4/5] Restarting containers on dk1..."
ssh "${DK1_HOST}" "cd ${DK1_APP_DIR} && docker-compose down --remove-orphans && docker-compose up -d"

echo ""
echo "[5/5] Waiting for healthcheck..."
sleep 3
ssh "${DK1_HOST}" "cd ${DK1_APP_DIR} && docker-compose ps"

echo ""
echo "=== Deployment Complete ==="
echo ""
echo "Logs: ssh ${DK1_HOST} 'cd ${DK1_APP_DIR} && docker-compose logs -f'"
echo "Stop: ssh ${DK1_HOST} 'cd ${DK1_APP_DIR} && docker-compose down'"
echo ""
