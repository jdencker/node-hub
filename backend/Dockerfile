FROM python:3.11.15-slim-bookworm

COPY --from=ghcr.io/astral-sh/uv:0.11.32 /uv /uvx /bin/

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy

WORKDIR /app

# Install runtime dependencies separately so application changes do not
# invalidate the dependency layer.
COPY pyproject.toml uv.lock ./
RUN uv sync \
    --locked \
    --no-dev \
    --no-install-project

COPY app/ ./app/
COPY alembic.ini ./
COPY migrations/ ./migrations/
COPY --chmod=755 docker-entrypoint.sh ./

# Install the backend package so its distribution metadata, including its
# version, is available at runtime.
RUN uv sync \
    --locked \
    --no-dev \
    --no-editable

ENV PATH="/app/.venv/bin:$PATH"

EXPOSE 8000

ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
