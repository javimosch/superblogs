#!/bin/bash
set -euo pipefail

# Build superblogs Docker image locally and push to registry
# Usage: ./scripts/build-and-push.sh [tag]

REGISTRY="ghcr.io"
REPO="javimosch/superblogs"
TAG="${1:-latest}"
IMAGE="${REGISTRY}/${REPO}:${TAG}"

echo "=== Superblogs Docker Build ==="
echo "Image: ${IMAGE}"
echo ""

cd "$(dirname "$0")/.."

echo "[1/4] Building image..."
docker build --platform linux/amd64 -t "${IMAGE}" .

echo ""
echo "[2/4] Tagging as latest..."
docker tag "${IMAGE}" "${REGISTRY}/${REPO}:latest"

echo ""
echo "[3/4] Pushing to registry..."
echo "    Make sure you're logged in: docker login ${REGISTRY}"
docker push "${IMAGE}"
docker push "${REGISTRY}/${REPO}:latest"

echo ""
echo "[4/4] Verifying remote image..."
docker manifest inspect "${IMAGE}" > /dev/null 2>&1 && echo "    ✓ Image available in registry" || echo "    ⚠ Could not verify remote image"

echo ""
echo "=== Build Complete ==="
echo "Image: ${IMAGE}"
echo ""
echo "To deploy on dk1, run:"
echo "    ./scripts/deploy-to-dk1.sh"
