VERSION = $(shell node -p "require('./package.json').version")
WRANGLER := pnpm dlx wrangler@4.149.0
WEB_CONFIG := apps/mobile/wrangler.jsonc
API_IMAGE := finly-api

.DEFAULT_GOAL := help

.PHONY: help install dev api web seed db-reset typecheck typecheck-fast lint test test-scrub \
	i18n verify verify-affected e2e web-build web-deploy api-image

help: ## List the available targets
	@grep -E '^[a-zA-Z0-9_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-16s %s\n", $$1, $$2}'

install: ## Install exactly what pnpm-lock.yaml records
	pnpm install --frozen-lockfile

dev: ## Run the API on :4000 and the app on the web on :8081, in watch mode
	pnpm dev

api: ## Run the API only, on :4000
	pnpm --filter @finly/api start

web: ## Run the app on the web only, on :8081
	pnpm --filter @finly/mobile dev

seed: ## Run the idempotent seed steps (stop the API first)
	pnpm seed

db-reset: ## Recreate the dev database with the DEMO data (stop the API first)
	pnpm --filter @finly/api db:reset

typecheck: ## Strict TypeScript in every package
	pnpm typecheck

typecheck-fast: ## TypeScript 7 --noEmit check in every package
	pnpm exec turbo run typecheck:fast

lint: ## ESLint in every package that has a lint script
	pnpm exec turbo run lint

test: ## Unit and integration tests in every package
	pnpm test

test-scrub: ## Log redaction and value scrubbing tests
	pnpm exec turbo run test:scrub

i18n: ## Check that id and en match and every problem code has a message
	pnpm --filter @finly/i18n check

verify: ## Everything CI runs: typecheck, lint, test, build and the i18n check
	pnpm verify
	pnpm --filter @finly/i18n check

verify-affected: ## pnpm verify for packages changed against main and their dependents
	pnpm verify:affected

e2e: ## Playwright on Expo web against a mocked API
	pnpm --filter @finly/mobile e2e

web-build: ## Static web export in apps/mobile/dist (EXPO_PUBLIC_API_URL must be https)
	pnpm --filter @finly/mobile build:web

web-deploy: web-build ## Build, then deploy the web export to Cloudflare (finly.weaveward.com)
	$(WRANGLER) deploy --config $(WEB_CONFIG)

api-image: ## Build the API container image, tagged with the root version
	docker build -f services/api/Dockerfile -t $(API_IMAGE):$(VERSION) -t $(API_IMAGE):latest .
