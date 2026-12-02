# SCARY STORIES WORKER (Fly app zyvo-scary-stories): Node + Playwright's Chromium + ffmpeg + the free Kokoro voice.
# Built from a staged context (worker/stage.mjs), never from the whole repo.
FROM mcr.microsoft.com/playwright:v1.63.0-noble
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg python3-pip && rm -rf /var/lib/apt/lists/* \
 && pip3 install --no-cache-dir --break-system-packages kokoro-onnx soundfile numpy
WORKDIR /app
COPY app/ /app/
COPY models/ /models/
RUN cd /app/scripts/horror-template && npm ci --omit=dev --no-audit --no-fund
ENV NODE_ENV=production ZYVO_KOKORO_DIR=/models PYTHON=python3 CHROME_CHANNEL=none SCARY_CACHE=/tmp/scary PORT=8080
CMD ["node", "/app/scripts/horror-template/worker/worker.mjs"]
