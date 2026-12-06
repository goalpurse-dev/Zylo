// NIGHTMARE WHEEL: the browser page for the website's pictures (web-assets.mjs): the real roster cards (the same
// drawCard as the video's hook) and clean room thumbnails (the room with nobody in it, no markers).
import { drawCard } from './overlays.js';
import { drawShot, SCALE } from './scene.js';

const canvas = document.getElementById('frame');
const ctx = canvas.getContext('2d');

/** one roster card, transparent around it: 300 x 400 px */
window.webCard = (card, side, rigs) => {
  canvas.width = 300; canvas.height = 400;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, 300, 400);
  drawCard(ctx, card, 150, 200, 264, 354, side, 0.4, rigs);
  return true;
};

/** a room, empty, the whole set at `width` px */
window.webRoom = (room, width = 640) => {
  const [RW, RH] = room.size;
  const W = width, H = Math.round((width * RH) / RW);
  canvas.width = W; canvas.height = H;
  const zoom = W / (RW * SCALE);
  const shot = { room: room.id, start: 0, end: 1, cam: { from: { cx: RW / 2, cy: RH / 2, zoom } }, props: {}, chars: [] };
  drawShot(ctx, W, H, {}, room, shot, 0.5);
  return true;
};

window.nwReady = true;
