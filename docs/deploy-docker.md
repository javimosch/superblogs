# Docker Deployment Guide

Deploy superblogs on dk1 using a pre-built Docker image with vps1 shared MongoDB.

## Architecture

```
+--------+     +------------------+     +------------------+
|  User  |---->| Traefik (dk1)    |---->| superblogs       |
+--------+     | :443 / :80       |     | container :3000  |
               +------------------+     +------------------+
                                              |
                                              | Tailscale
                                              v
                                       +------------------+
                                       | mongo-shared     |
                                       | (vps1 :27019)    |
                                       +------------------+
```

## Prerequisites

- Docker installed locally (for build)
- Docker + docker-compose on dk1
- Access to `ghcr.io` (GitHub Container Registry) or another registry
- `ghcr.io/javimosch/superblogs` image pushed

## Files

| File | Purpose |
|---|---|
| `Dockerfile` | Multi-stage build, lean production image |
| `docker-compose.yml` | dk1 deployment config |
| `.env.deploy` | Production env vars (secrets) |
| `scripts/build-and-push.sh` | Build image locally, push to registry |
| `scripts/deploy-to-dk1.sh` | Deploy on dk1 via SSH |

## Quick Start

### 1. Configure secrets

Edit `.env.deploy`:

```bash
# Change these before deploying
JWT_ACCESS_SECRET=$(openssl rand -base64 32)
JWT_REFRESH_SECRET=$(openssl rand -base64 32)
ADMIN_PASSWORD=$(openssl rand -base64 16)
```

### 2. Build and push image

```bash
./scripts/build-and-push.sh
```

> Requires `docker login ghcr.io` with a PAT.

### 3. Deploy to dk1

```bash
./scripts/deploy-to-dk1.sh
```

### 4. Configure hotify-cli on dk1

```bash
ssh dk1

hotify-cli add \
  --id superblogs \
  --name "Superblogs" \
  --domain blogs \
  --port 3001 \
  --command "cd /opt/superblogs && docker-compose up -d" \
  --source "ghcr.io/javimosch/superblogs"

hotify-cli setup-dns --id superblogs --ip 92.113.145.178
hotify-cli setup-traefik --id superblogs
```

## Manual Operations on dk1

```bash
# View logs
ssh dk1 'cd /opt/superblogs && docker-compose logs -f'

# Restart
ssh dk1 'cd /opt/superblogs && docker-compose restart'

# Update (pull latest image + restart)
ssh dk1 'cd /opt/superblogs && docker-compose pull && docker-compose up -d'

# Stop
ssh dk1 'cd /opt/superblogs && docker-compose down'
```

## MongoDB

- **Host**: vps1 (`100.108.74.86:27019` via Tailscale)
- **Database**: `superblogs`
- **Auth**: None (Tailscale network is the security boundary)
