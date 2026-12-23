$ErrorActionPreference = 'Stop'

if (-not (Test-Path .env)) {
    Copy-Item .env.example .env
    Write-Host 'Created .env from .env.example. Edit the secrets and settings, then run this script again.'
    exit 1
}

docker compose config --quiet
docker compose up --detach --build
docker compose ps
