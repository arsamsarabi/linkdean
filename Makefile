# Dev Compose helpers. From the repo root: `make dev`
COMPOSE_DEV := docker compose -f deploy/docker/docker-compose.dev.yml

.PHONY: dev dev-d down logs db

## Full stack with live reload (foreground)
dev:
	$(COMPOSE_DEV) up --build

## Full stack detached
dev-d:
	$(COMPOSE_DEV) up -d --build

## Stop the dev stack (keeps volumes)
down:
	$(COMPOSE_DEV) down

## Follow all service logs
logs:
	$(COMPOSE_DEV) logs -f

## Postgres + Meilisearch only (for host cargo / pnpm)
db:
	$(COMPOSE_DEV) up -d db meilisearch
