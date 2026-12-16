# PetroSense AI backend: FastAPI + AI Copilot (RAG) + ML models.
#
# Build:  docker build -t petrosense-backend ./backend
# Run:    docker run --env-file backend/.env -p 8000:8000 petrosense-backend
# Render: render.yaml at the repo root builds this file (see docs/deployment.md).

FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    # Hugging Face cache inside the image, so the embedding model is not downloaded on every start
    HF_HOME=/app/.cache/huggingface \
    PORT=8000

# libgomp1: needed by xgboost / scikit-learn; curl: for the container health check
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# CPU-only PyTorch first (about 200 MB instead of 2 GB with CUDA); sentence-transformers needs it
RUN pip install torch --index-url https://download.pytorch.org/whl/cpu

# Dependencies before the code, so code changes do not reinstall everything
COPY requirements.txt requirements-copilot.txt requirements-ml.txt ./
RUN pip install -r requirements.txt -r requirements-copilot.txt -r requirements-ml.txt

COPY . .

# Bake the embedding model and the SOP index into the image. At runtime CHROMA_DIR can point
# at a persistent disk; the app rebuilds the index there on first start if it is empty.
RUN python -m copilot.ingest \
    && python -c "from copilot.store import embed_query; embed_query('warm up')"

RUN chmod +x docker-entrypoint.sh \
    && useradd --create-home --uid 1000 app \
    && mkdir -p /var/data \
    && chown -R app:app /app /var/data
USER app

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD curl -fsS "http://127.0.0.1:${PORT}/health" || exit 1

ENTRYPOINT ["./docker-entrypoint.sh"]
