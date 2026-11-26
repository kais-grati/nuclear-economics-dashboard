# syntax=docker/dockerfile:1
FROM node:20-alpine AS web
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM python:3.12-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    NUCLEAR_DATA_DIR=/app/data \
    NUCLEAR_BACKTEST_FILE=/app/backtest/results.json
WORKDIR /app
COPY pyproject.toml README.md ./
COPY engine ./engine
COPY api ./api
COPY data ./data
COPY backtest ./backtest
RUN pip install --no-cache-dir .
COPY --from=web /app/web/dist ./web/dist
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=3)"
CMD ["uvicorn", "api.main:app", "--host", "0.0.0.0", "--port", "8000"]
