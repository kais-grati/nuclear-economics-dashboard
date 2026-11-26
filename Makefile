.PHONY: install api web test lint typecheck release backtest

install:
	python3 -m venv .venv
	.venv/bin/pip install -e '.[dev]'
	cd web && npm install

api:
	.venv/bin/uvicorn api.main:app --reload --port 8000

web:
	cd web && npm run dev

test:
	.venv/bin/pytest
	cd web && npm test

lint:
	.venv/bin/ruff check engine api tests backtest
	cd web && npm run lint

typecheck:
	.venv/bin/mypy engine api
	cd web && npm run typecheck

backtest:
	.venv/bin/python backtest/leave_one_out.py

release: backtest
	.venv/bin/python scripts/release_check.py
