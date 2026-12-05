# NIGHTMARE WHEEL WORKER (Fly app zyvo-nightmare-wheel): Node + Playwright's Chromium + ffmpeg + the free Kokoro voice,
# the renderer, its characters / rooms / sound library. Built from a staged context (worker/stage.mjs), never the repo.
FROM mcr.microsoft.com/playwright:v1.63.0-noble
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg python3-pip && rm -rf /var/lib/apt/lists/* \
 && pip3 install --no-cache-dir --break-system-packages kokoro-onnx soundfile numpy
WORKDIR /app
COPY app/ /app/
COPY models/ /models/
RUN cd /app/scripts && npm ci --omit=dev --no-audit --no-fund
ENV NODE_ENV=production ZYVO_KOKORO_DIR=/models PYTHON=python3 CHROME_CHANNEL=none SCARY_CACHE=/tmp/nw-cache PORT=8080
CMD ["node", "/app/scripts/nightmare-wheel/worker/worker.mjs"]
