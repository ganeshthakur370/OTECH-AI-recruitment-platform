#!/usr/bin/env sh
set -eu

if [ ! -f .env ]; then
  cp .env.example .env
  printf '%s\n' 'Created .env from .env.example. Edit secrets and settings, then run this script again.'
  exit 1
fi

docker compose config --quiet
docker compose up --detach --build
docker compose ps
