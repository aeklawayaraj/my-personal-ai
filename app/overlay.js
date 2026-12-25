// Corner shapes follow the system, as in Opensky's other windows.
if (!/Mac/.test(navigator.platform))
  document.documentElement.classList.add("win");
if (navigator.platform.startsWith("Win"))
  document.documentElement.classList.add("windows");
// The full-screen window can be a fraction of a DIP wider than the monitor.
// Position its marks from the native pixel offset when supplied.
function overlayPoint({ x, y }, pixel) {
  if (pixel)
    return { x: pixel.x / devicePixelRatio, y: pixel.y / devicePixelRatio };
  return { x: (x * innerWidth) / 1000, y: (y * innerHeight) / 1000 };
}
const place = (el, left, top, width, height) =>
  Object.assign(el.style, {
    left: left + "px",
    top: top + "px",
    width: width + "px",
    height: height + "px",
  });
// A box stands a little outside its target, but never off the screen.
function drawBox(el, x, y, w, h) {
  const edge = 4;
  const left = Math.max(edge, x - 10);
  const top = Math.max(edge, y - 10);
  const right = Math.min(innerWidth - edge, x + w + 10);
  const bottom = Math.min(innerHeight - edge, y + h + 10);
  place(el, left, top, Math.max(0, right - left), Math.max(0, bottom - top));
}
function drawLine(el, x, y, w, h) {
  place(el, x, y, w, h);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "100%");
  svg.innerHTML = '<line x2="100%" y2="100%"/>';
  el.append(svg);
}
// Personal AI's own pointer, the peak of its logo. The tip is the exact place.
// It stays calmly parked in the bottom-right corner when idle, smoothly glides
// to any target to click, and dips as it presses.
let peak;
function ensurePointer() {
  if (!peak?.isConnected) {
    peak = document.createElement("div");
    peak.innerHTML =
      '<svg viewBox="12 20 102 80"><path d="M18 87 65 29q4-5 7 1l37 57-38-24z"/></svg>';
    peak.className = "pointer parked";
    const start = parkPoint();
    peak.style.transform = `translate(${start.x}px, ${start.y}px)`;
    document.body.append(peak);
    void peak.offsetWidth;
  }
  return peak;
}
function parkPoint() {
  return {
    x: Math.max(24, innerWidth - 44),
    y: Math.max(24, innerHeight - 72),
  };
}
function parkPointer() {
  const el = ensurePointer();
  const { x, y } = parkPoint();
  el.className = "pointer parked";
  el.style.transform = `translate(${x}px, ${y}px)`;
}
function movePointer(step, pixel) {
  const { x, y } = overlayPoint(step, pixel);
  const el = ensurePointer();
  el.className = step.slow ? "pointer slow" : "pointer";
  el.style.transform = `translate(${x}px, ${y}px)`;
}
function tapPointer() {
  if (!peak) return;
  peak.classList.remove("tap");
  void peak.offsetWidth;
  peak.classList.add("tap");
}
function clearMarksOnly() {
  if (peak?.isConnected) document.body.replaceChildren(peak);
  else document.body.replaceChildren();
}
function add(action) {
  const el = document.createElement("div");
  el.className = "mark " + action;
  document.body.append(el);
  return el;
}
sky.on("clear", () => clearMarksOnly());
sky.on("mark", (s, pixel) => {
  if (s.action === "theme") {
    if (typeof applyTheme === "function") applyTheme(s.theme);
    return;
  }
  if (s.action === "park") return parkPointer();
  if (s.action === "pointer") return movePointer(s, pixel);
  if (s.action === "tap") return tapPointer();
  if (s.action === "numbers") {
    clearMarksOnly();
    for (const [i, { x, y }] of s.points.entries()) {
      const badge = add("number");
      badge.style.left = x + "px";
      badge.style.top = y + "px";
      badge.textContent = String(i + 1);
    }
    return;
  }
  const el = add(s.action);
  const { x, y } = overlayPoint(s, pixel);
  if (s.action === "label") {
    place(el, x, y, 0, 0);
    return placeLabel(el, s, x, y);
  }
  const w = ((s.w || 0) * innerWidth) / 1000;
  const h = ((s.h || 0) * innerHeight) / 1000;
  if (s.action === "line") drawLine(el, x, y, w, h);
  else drawBox(el, x, y, w, h);
  if (s.text) placeCaption(el, s.text);
});
if (typeof window !== "undefined") {
  window.addEventListener("resize", () => {
    if (peak?.classList.contains("parked")) parkPointer();
  });
}
