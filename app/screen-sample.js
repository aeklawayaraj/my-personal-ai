// Both Electron's video frame and the Linux compositor supply native pixels.
// Keep the two edges inside the requested rectangle and return what we drew.
function detailRect(width, height, { x, y, w, h }) {
  const left = Math.ceil((width * x) / 1000);
  const top = Math.ceil((height * y) / 1000);
  const wide = Math.floor((width * (x + w)) / 1000) - left;
  const tall = Math.floor((height * (y + h)) / 1000) - top;
  if (!(
    wide > 0 &&
    tall > 0 &&
    left >= 0 &&
    top >= 0 &&
    left + wide <= width &&
    top + tall <= height
  ))
    throw Error("Invalid region");
  return {
    rect: { x: left, y: top, width: wide, height: tall },
    region: {
      x: (left * 1000) / width,
      y: (top * 1000) / height,
      w: (wide * 1000) / width,
      h: (tall * 1000) / height,
    },
  };
}

// Draw a subtle 0–1000 coordinate ruler onto the offscreen frame sent to the AI.
// Labels appear on all 4 edges with 50-unit ticks so corners stay accurate.
// The user's real screen stays untouched.
function drawGrid(ctx, w, h) {
  ctx.save();
  ctx.strokeStyle = "rgba(0, 210, 255, 0.24)";
  ctx.lineWidth = 1;
  const fontSize = Math.max(10, Math.round(Math.min(w, h) / 68));
  ctx.font = `600 ${fontSize}px sans-serif`;
  ctx.textBaseline = "top";
  for (let n = 50; n < 1000; n += 100) {
    const tx = Math.round((w * n) / 1000) + 0.5;
    const ty = Math.round((h * n) / 1000) + 0.5;
    ctx.beginPath();
    ctx.moveTo(tx, 0);
    ctx.lineTo(tx, 8);
    ctx.moveTo(0, ty);
    ctx.lineTo(8, ty);
    ctx.stroke();
  }
  for (let n = 100; n < 1000; n += 100) {
    const px = Math.round((w * n) / 1000) + 0.5;
    const py = Math.round((h * n) / 1000) + 0.5;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(w, py);
    ctx.stroke();
    const label = String(n);
    const tw = ctx.measureText(label).width;
    const bh = fontSize + 3;
    ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
    ctx.fillRect(px - tw / 2 - 2, 2, tw + 4, bh);
    ctx.fillRect(px - tw / 2 - 2, h - bh - 2, tw + 4, bh);
    ctx.fillRect(2, py - fontSize / 2 - 1, tw + 4, bh);
    ctx.fillRect(w - tw - 6, py - fontSize / 2 - 1, tw + 4, bh);
    ctx.fillStyle = "rgba(180, 245, 255, 0.92)";
    ctx.fillText(label, px - tw / 2, 3);
    ctx.fillText(label, px - tw / 2, h - bh - 1);
    ctx.fillText(label, 4, py - fontSize / 2);
    ctx.fillText(label, w - tw - 4, py - fontSize / 2);
  }
  ctx.restore();
}

function drawScreen(
  canvas,
  source,
  rect,
  detail = false,
  grid = false,
  _background = false,
) {
  const { x, y, width, height } = rect;
  // Keep full-frame dimensions and JPEG quality identical between background
  // listening frames and request frames so guard.recheck() / patchMatches()
  // always compare aligned pixels before clicking.
  const maxEdge = detail ? 1920 : 1600;
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(source, x, y, width, height, 0, 0, w, h);
  if (grid && !detail) drawGrid(ctx, w, h);
  const quality = detail ? 0.92 : 0.82;
  return canvas.toDataURL("image/jpeg", quality);
}

// Freeze just this frame while encoding both images. Only the close-up goes
// to the model. The overview stays local for focus and later click checks.
function detailSample(canvas, video, box) {
  const sample = new VideoFrame(video, { timestamp: 0 });
  try {
    const { displayWidth: width, displayHeight: height } = sample;
    const { rect, region } = detailRect(width, height, box);
    return {
      frame: drawScreen(canvas, sample, { x: 0, y: 0, width, height }),
      image: drawScreen(document.createElement("canvas"), sample, rect, true),
      region,
    };
  } finally {
    sample.close();
  }
}
if (typeof module !== "undefined")
  module.exports = { detailRect, drawScreen, drawGrid, detailSample };
