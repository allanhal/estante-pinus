#!/usr/bin/env bash
# pnpm ship ["mensagem do commit"]
# Commita tudo, faz push para o GitHub e publica na NAS (docs/selfhost.md).
set -euo pipefail

HOST="${SHIP_HOST:-server}"
REMOTE_DIR="${SHIP_DIR:-~/estante-pinus}"

cd "$(git rev-parse --show-toplevel)"

pnpm build >/dev/null

if [ -n "$(git status --porcelain)" ]; then
  git add -A
  git commit -m "${1:-Update}"
fi
git push

COMMIT="$(git rev-parse --short HEAD)"
echo "Deploying $COMMIT to $HOST:$REMOTE_DIR"

git archive --format=tar.gz HEAD \
  package.json pnpm-lock.yaml index.html vite.config.js src public \
  Dockerfile nginx.conf compose.yaml .dockerignore .node-version |
  ssh "$HOST" "cd $REMOTE_DIR && tar xzf - && GIT_COMMIT=$COMMIT docker compose --profile tunnel up -d --build"

echo "Deployed $COMMIT"
