# CLIPPING STUDIO WORKER (Fly app zyvo-clipping): Node + ffmpeg (libass for captions) + Python with MediaPipe (facecam
# + cutout mask + face tracking), faster-whisper (captions, clip finder), yt-dlp (Twitch / Kick VOD links, never YouTube),
# the free Kokoro voice, Noto fonts (captions in any language, colour emojis: OFL). CPU only, no GPU.
# Built from a staged context (worker/stage.mjs), never the repo.
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg python3 python3-pip fonts-dejavu-core fonts-noto-core fonts-noto-cjk fonts-noto-color-emoji ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && pip3 install --no-cache-dir --break-system-packages mediapipe opencv-python-headless faster-whisper kokoro-onnx soundfile numpy pillow pypdf python-docx yt-dlp
# the whisper models (small: captions, base: the long-upload moment scan), fetched once at build time
ENV HF_HOME=/models/hf
RUN python3 -c "from faster_whisper import WhisperModel as W; W('small', device='cpu', compute_type='int8'); W('base', device='cpu', compute_type='int8')"
WORKDIR /app
COPY app/ /app/
COPY models/ /models/
RUN cd /app/scripts/clipping && npm ci --omit=dev --no-audit --no-fund
ENV NODE_ENV=production ZYVO_KOKORO_DIR=/models PYTHON=python3 CLIP_FONTS=/app/render-worker/assets/fonts \
    CLIP_WATERMARK=/app/scripts/horror-template/assets/made-with-zyvo.png CLIP_GAMEPLAY_DIR=/tmp/clip-gameplay CLIP_MUSIC_DIR=/app/public/clipping/music PORT=8080
CMD ["node", "/app/scripts/clipping/worker/worker.mjs"]
