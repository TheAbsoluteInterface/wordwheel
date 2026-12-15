// The focus stays fixed. Nearby words follow the same curve as they advance
// from the coil to the reading line. Only visible words need to be laid out.
const canvas = document.querySelector("#flow");
const ctx = canvas.getContext("2d");
const tau = Math.PI * 2;
const clamp = (n) => Math.min(1, Math.max(0, n));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (n) => n * n * (3 - 2 * n);
const turnCount = 4;
export const rebuildTime = 1700;
let frame, previous;

function geometry(w, h, zoom) {
  const portrait = w < 760 && h > w * 0.82;
  const cx = w / 2,
    cy = h * (portrait ? 0.55 : 0.5);
  // Reserve extra room for the focus without magnifying its neighbors. The
  // layout depends only on the slider, never on the length of the current word.
  const extra = Math.max(0, zoom - 1);
  const shift = portrait ? 0 : w * 0.055 * extra;
  const r = portrait
    ? Math.min(w * 0.245, h * 0.203 - h * 0.055 * extra)
    : Math.min(w * 0.129 - shift, h * 0.39);
  const ox = portrait ? w * 0.69 : w * 0.85 + shift,
    oy = portrait ? cy - h * (0.291 + 0.035 * extra) : cy;
  const fw = w * (portrait ? 0.308 + 0.1 * extra : 0.145) + shift * 2,
    fh = Math.min(h * 0.23, w * (portrait ? 0.106 : 0.062));
  const head = portrait ? Math.PI * 0.5 : Math.PI + 0.06;
  const size = Math.min(fh * 1.23, 138) * zoom;
  const frameHeight = Math.min(fh * (1 + extra), h * (portrait ? 0.16 : 0.38));
  return {
    w,
    h,
    cx,
    cy,
    fw,
    fh,
    ox,
    oy,
    r,
    head,
    portrait,
    size,
    shift,
    extra,
    frameHeight,
  };
}

// The last turn straightens into a ring, then unwinds to nothing.
function coil(g, p) {
  const { ox, oy, r, head, portrait } = g;
  const circle = clamp((p - 0.85) / 0.05);
  const turns = p < 0.85 ? mix(turnCount, 1, p / 0.85) : clamp((1 - p) * 10);
  const points = [];
  let length = 0;
  for (let i = 0; i <= Math.ceil(turns * 150); i++) {
    const u = Math.min(i / 150, turns),
      a = head + u * tau;
    const radius = r * (1 - ((1 - circle) * u) / turnCount);
    // On a phone the orbit returns to the reading line from above.
    const x = ox + Math.cos(a) * radius,
      y = oy + Math.sin(a) * radius;
    const last = points.at(-1);
    if (last) length += Math.hypot(x - last.x, y - last.y);
    points.push({ x, y, length, radius, a: a + Math.PI / 2 + 0.04 });
  }
  return { points, length, turns };
}
function sample(path, d) {
  let lo = 0,
    hi = path.points.length - 1;
  while (hi > lo + 1) {
    const m = (hi + lo) >> 1;
    if (path.points[m].length <= d) lo = m;
    else hi = m;
  }
  const a = path.points[lo],
    b = path.points[hi];
  const t = clamp((d - a.length) / (b.length - a.length || 1));
  return {
    x: mix(a.x, b.x, t),
    y: mix(a.y, b.y, t),
    angle: mix(a.a, b.a, t),
    radius: mix(a.radius, b.radius, t),
  };
}
function stroke(alpha, width = 1) {
  ctx.globalAlpha = alpha;
  ctx.lineWidth = width;
  ctx.stroke();
}
function dot(x, y, r, alpha) {
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, tau);
  ctx.fill();
}
function guide(g, path, start) {
  const { cx, cy, fw, fh, w, h, r, portrait } = g;
  const { points, length, turns } = path;
  const lead = points[0];
  const width = Math.max(0.7, Math.min(w / 1250, 1.4));
  const side = portrait ? fh * 0.52 : fh * 0.285;
  ctx.lineCap = "round";
  // Fine threads open around the central word and meet at two fixed points.
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx - fw, cy);
    ctx.bezierCurveTo(
      cx - fw * 0.68,
      cy,
      cx - fw * 0.81,
      cy + dir * g.frameHeight,
      cx,
      cy + dir * g.frameHeight,
    );
    ctx.bezierCurveTo(
      cx + fw * 0.81,
      cy + dir * g.frameHeight,
      cx + fw * 0.68,
      cy,
      cx + fw,
      cy,
    );
    stroke(0.28, width);
    const x = cx + dir * fw;
    dot(x, cy, width * 3, 0.96);
    dot(x, cy, width * 6, 0.12);
  }
  ctx.beginPath();
  ctx.moveTo(cx - fw, cy);
  if (portrait) {
    ctx.bezierCurveTo(w * 0.08, cy, w * 0.23, cy + h * 0.21, -8, cy + h * 0.21);
  } else {
    ctx.bezierCurveTo(
      cx - fw * 1.22,
      cy,
      cx - fw * 1.25,
      cy + side,
      cx - fw * 1.65,
      cy + side,
    );
    ctx.lineTo(0, cy + side);
  }
  stroke(0.4, width);
  if (!turns) return;
  const emerging = clamp((length - start) / (r * 0.45));
  const joining = clamp(1 - start / (r * 0.5));
  if (joining > 0) {
    ctx.beginPath();
    ctx.moveTo(cx + fw, cy);
    if (portrait)
      ctx.bezierCurveTo(w * 0.975, cy, w * 0.987, lead.y, lead.x, lead.y);
    else
      ctx.bezierCurveTo(
        cx + fw * 1.2,
        cy,
        lead.x - r * 0.03,
        cy + side * 1.6,
        lead.x,
        lead.y,
      );
    stroke(0.57 * joining * emerging, width);
  }
  const tip = sample(path, start);
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  for (const pt of points) if (pt.length > start) ctx.lineTo(pt.x, pt.y);
  stroke(0.48 * emerging, width);
  // Small waypoints follow the thread, stopping exactly at the receding tip.
  for (let d = 0; d < length; d += r * 0.24) {
    if (d < start) continue;
    const pt = sample(path, d);
    dot(pt.x, pt.y, width * 1.5, 0.76 * emerging);
  }
  const end = points.at(-1);
  dot(end.x, end.y, width * 3.1, emerging);
  dot(end.x, end.y, width * 6, 0.12 * emerging);
  if (start > 0) dot(tip.x, tip.y, width * 3.2, emerging);
}
function layout(state, g, path) {
  const { wordAt, at, settings } = state;
  const { cx, cy, fw, fh, w, h, portrait, r } = g;
  const slots = new Map();
  const widthOf = (text) => Math.max(0.15, ctx.measureText(text).width / 100);
  function add(offset, x, y, size, maxWidth, alpha, angle = 0, d = null) {
    const text = wordAt(offset);
    if (!text) return;
    const width = widthOf(text);
    slots.set(at + offset, {
      text,
      x,
      y,
      size: Math.min(size, maxWidth / width),
      alpha,
      angle,
      d,
    });
  }
  add(
    0,
    cx,
    cy,
    Math.min(g.size * settings.size, g.frameHeight * 1.44),
    fw * 1.47,
    1,
  );
  // The next word has its own horizontal landing spot at the spiral mouth.
  const nextSize = portrait ? fh * 0.61 : fh * 0.4;
  if (portrait)
    add(
      1,
      w * 0.84,
      cy - h * (0.047 + 0.083 * g.extra),
      nextSize,
      w * 0.24,
      0.9,
    );
  else add(1, w * 0.683 + g.shift * 2, cy, nextSize, w * 0.062, 0.9);
  let d = r * 0.15;
  for (let k = 2; k < 125; k++) {
    const text = wordAt(k);
    if (!text || d >= path.length) break;
    const pt = sample(path, d);
    if (pt.radius < r * 0.22) break;
    const size = Math.max(7, r * 0.119) * (0.6 + (0.4 * pt.radius) / r);
    const span = Math.min(size * widthOf(text), pt.radius * 0.95);
    const middle = d + span / 2;
    if (d + span > path.length) break;
    const point = sample(path, middle);
    const a = point.angle - tau;
    const inset = (r * 0.117) / point.radius;
    add(
      k,
      mix(point.x, g.ox, inset),
      mix(point.y, g.oy, inset),
      size,
      span,
      0.34 + (0.53 * point.radius) / r,
      a,
      middle,
    );
    d += span + size * 0.91;
  }
  const fade = settings.exit === "fade";
  let distance = 0;
  const span = portrait ? w * 0.43 : cx - fw;
  for (let k = 1; k < 25; k++) {
    const text = wordAt(-k);
    if (!text) break;
    const progress = clamp(distance / span);
    const size = (portrait ? fh * 0.64 : fh * 0.435) * (1 - progress * 0.42);
    const width = Math.min(size * widthOf(text), span * 0.42);
    distance += size * 0.91 + width / 2;
    const t = distance / span;
    const x = portrait ? w * 0.173 - w * 0.21 * t : cx - fw - distance;
    const y = portrait ? cy + h * (0.03 + 0.07 * g.extra + 0.213 * t) : cy;
    const alpha = fade ? 0.9 * (1 - clamp(t)) ** 1.35 : 0.84;
    add(-k, x, y, size, width, alpha);
    if (t > 1.2) break;
    distance += width / 2;
  }
  return slots;
}
function paint(g, state, path, slots, oldSlots, t, reveal) {
  const { settings } = state;
  const start = path.length * (1 - reveal);
  ctx.clearRect(0, 0, g.w, g.h);
  ctx.fillStyle = ctx.strokeStyle = settings.thread;
  guide(g, path, start);
  ctx.fillStyle = settings.ink;
  const ids = new Set([...oldSlots.keys(), ...slots.keys()]);
  const texts = [];
  for (const id of ids) {
    let a = oldSlots.get(id),
      b = slots.get(id);
    if (!a) a = { ...b, alpha: 0 };
    if (!b) b = { ...a, alpha: 0, x: a.x < g.cx ? -g.w * 0.11 : a.x };
    const alpha = mix(a.alpha, b.alpha, t);
    if (alpha <= 0.008) continue;
    const size = mix(a.size, b.size, t);
    let x = mix(a.x, b.x, t),
      y = mix(a.y, b.y, t),
      angle = mix(a.angle, b.angle, t);
    // Interpolate along the winding path, not across the circle's chords.
    if (a.d != null && b.d != null && path.length) {
      const p = sample(path, mix(a.d, b.d, t));
      const inset = (g.r * 0.117) / Math.max(p.radius, g.r * 0.1);
      x = mix(p.x, g.ox, inset);
      y = mix(p.y, g.oy, inset);
      angle = p.angle - tau;
    }
    const appear =
      reveal === 1 || id <= state.at
        ? 1
        : clamp(((b.d || 0) - start) / (g.r * 0.2) + reveal ** 20);
    texts.push({ x, y, angle, size, text: b.text, alpha: alpha * appear });
  }
  texts.sort((a, b) => a.size - b.size);
  for (const { x, y, angle, size, text, alpha } of texts) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(size / 100, size / 100);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
  canvas.dataset.turns = path.turns.toFixed(3);
  canvas.dataset.reveal = reveal.toFixed(2);
}
export function stopFlow() {
  cancelAnimationFrame(frame);
  previous = null;
}
export function drawFlow({
  settings,
  wordAt,
  at,
  count,
  direction,
  ms,
  rebuild,
}) {
  cancelAnimationFrame(frame);
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(devicePixelRatio || 1, 2.5);
  if (
    canvas.width !== Math.round(w * dpr) ||
    canvas.height !== Math.round(h * dpr)
  ) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const g = geometry(w, h, settings.centerSize / 100);
  document
    .getElementById("focusDot")
    .style.setProperty("--focus-y", `${g.cy}px`);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.font =
    settings.font === "Serif"
      ? `450 100px 'Source Serif', Georgia, serif`
      : `450 100px 'DM Sans', sans-serif`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  const progress = count > 1 ? at / (count - 1) : 1;
  const state = { settings, at, wordAt };
  const path = coil(g, progress);
  const slots = layout(state, g, path);
  const animate =
    settings.motion &&
    direction &&
    previous &&
    previous.at + direction === at &&
    previous.count === count;
  const oldSlots = animate ? previous.slots : slots;
  if (animate) {
    // Both words touching the focus jump to their final slots on frame one.
    // Only the surrounding spiral and trail interpolate, in either direction.
    for (const id of [previous.at, at]) {
      if (slots.has(id)) oldSlots.set(id, slots.get(id));
      else oldSlots.delete(id);
    }
  }
  const prevProgress = animate ? previous.progress : progress;
  const growing = rebuild && settings.motion && count > 1;
  const time = growing ? rebuildTime : animate ? Math.min(245, ms * 0.45) : 0;
  previous = { at, count, progress, slots };
  canvas.setAttribute(
    "aria-label",
    `Current word: ${wordAt(0)}. ${count - at - 1} words remaining in ${settings.scope}.`,
  );
  const began = performance.now();
  function tick(now) {
    const u = time ? clamp((now - began) / time) : 1;
    const t = growing ? 1 : 1 - (1 - u) ** 3;
    const current = t === 1 ? path : coil(g, mix(prevProgress, progress, t));
    paint(g, state, current, slots, oldSlots, t, growing ? smooth(u) : 1);
    if (u < 1) frame = requestAnimationFrame(tick);
  }
  tick(began);
}
