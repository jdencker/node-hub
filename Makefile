PYTHON := .venv/bin/python
RUFF := .venv/bin/ruff
ALEMBIC := .venv/bin/alembic
UV := uv

UV_PROJECT_ENVIRONMENT := $(abspath .venv)
export UV_PROJECT_ENVIRONMENT

.PHONY: \
	setup sync-backend lock-backend \
	up up-prod down wipe \
	migrate migration-check migration-current \
	format format-check lint lint-fix test \
	frontend-lint frontend-format frontend-format-check frontend-test \
	frontend-build frontend-demo-build \
	check fix-backend

setup: sync-backend
	npm ci --prefix frontend

sync-backend:
	$(UV) sync --project backend --extra dev --locked

lock-backend:
	$(UV) lock --project backend

up:
	./start_containers.sh

up-prod:
	./start_containers.sh prod

down:
	./stop_containers.sh

wipe:
	./stop_containers.sh wipe

migrate:
	$(ALEMBIC) -c backend/alembic.ini upgrade head

migration-check:
	$(ALEMBIC) -c backend/alembic.ini check

migration-current:
	$(ALEMBIC) -c backend/alembic.ini current

format:
	$(RUFF) format --no-cache --config backend/pyproject.toml \
		backend/app backend/migrations backend/tests

format-check:
	$(RUFF) format --check --no-cache --config backend/pyproject.toml \
		backend/app backend/migrations backend/tests

lint:
	$(RUFF) check --no-cache --config backend/pyproject.toml \
		backend/app backend/migrations backend/tests

lint-fix:
	$(RUFF) check --fix --no-cache --config backend/pyproject.toml \
		backend/app backend/migrations backend/tests

test:
	$(PYTHON) -m pytest -q -c backend/pyproject.toml

frontend-lint:
	npm run lint --prefix frontend

frontend-format:
	npm run format --prefix frontend

frontend-format-check:
	npm run format:check --prefix frontend

frontend-test:
	npm run test:run --prefix frontend

frontend-build:
	npm run build --prefix frontend

frontend-demo-build:
	npm run build:demo --prefix frontend

check: lint format-check test frontend-lint frontend-format-check frontend-test frontend-build frontend-demo-build

fix-backend: format lint-fix test
