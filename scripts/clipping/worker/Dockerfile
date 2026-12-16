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
# the free Kokoro voice (354 MB), downloaded on Fly's builder from the kokoro-onnx release instead of uploaded from the
# laptop (owner 2026-12-16: every deploy sent 361 MB and took 44 min). Pinned by SHA-256 (the same bytes as the laptop's
# copy, checked 2026-12-16): a changed file fails the build. Before COPY app/ so code-only deploys reuse this layer.
RUN mkdir -p /models && python3 -c "import hashlib,urllib.request as u; B='https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/'; F={'kokoro-v1.0.onnx':'7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5','voices-v1.0.bin':'bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d'}; [u.urlretrieve(B+n,'/models/'+n) for n in F]; bad=[n for n,w in F.items() if hashlib.sha256(open('/models/'+n,'rb').read()).hexdigest()!=w]; assert not bad, bad; print('kokoro models ok')"
WORKDIR /app
COPY app/ /app/
RUN cd /app/scripts/clipping && npm ci --omit=dev --no-audit --no-fund
ENV NODE_ENV=production ZYVO_KOKORO_DIR=/models PYTHON=python3 CLIP_FONTS=/app/render-worker/assets/fonts \
    CLIP_WATERMARK=/app/scripts/horror-template/assets/made-with-zyvo.png CLIP_GAMEPLAY_DIR=/tmp/clip-gameplay CLIP_MUSIC_DIR=/app/public/clipping/music PORT=8080
CMD ["node", "/app/scripts/clipping/worker/worker.mjs"]
