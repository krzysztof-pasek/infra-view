#!/bin/sh
set -e

cd "$(dirname "$0")"

case "${1:-}" in
  -build)
    image="infra-view-frontend:$(date -u +%Y-%m-%d-%H%M%S)"
    docker build --pull -t "$image" -t infra-view-frontend:local .
    echo "Built: $image"
    ;;
  -start)
    docker compose -f ../docker-compose.yml up -d --pull never frontend
    ;;
  *)
    echo "Usage: ./frontend.sh -build or -start"
    exit 1
    ;;
esac