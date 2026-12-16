#!/bin/sh
# Container start: uvicorn on $PORT (Render sets PORT; locally it is 8000).
# Tables and the 8 demo assets are created by the app itself on startup (SEED_ON_STARTUP).
set -e

# Copy the baked-in ML models to the persistent disk the first time, so models retrained
# in the cloud survive redeploys. Only runs when ML_MODELS_DIR points somewhere else.
if [ -n "$ML_MODELS_DIR" ] && [ "$ML_MODELS_DIR" != "/app/models" ]; then
    mkdir -p "$ML_MODELS_DIR"
    if [ -z "$(ls -A "$ML_MODELS_DIR" 2>/dev/null)" ]; then
        echo "Copying ML models to $ML_MODELS_DIR"
        cp -r /app/models/. "$ML_MODELS_DIR"/
    fi
fi

exec uvicorn app.main:app \
    --host 0.0.0.0 \
    --port "${PORT:-8000}" \
    --proxy-headers \
    --forwarded-allow-ips="*" \
    --workers 1
