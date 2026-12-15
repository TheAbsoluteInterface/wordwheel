const wheel = document.querySelector("#wheel"),
  words = document.querySelector("#words");
const dial = document.querySelector("#dial");
const ticks = [];
for (const side of [1, -1]) {
  ticks.push(`<g transform="scale(${side} 1)">`);
  for (let i = -32; i <= 32; i++) {
    const major = i % 5 === 0,
      angle = i * 1.85,
      length = major ? 24 : 10;
    const color = i === 0 ? "var(--gold)" : "#d0d5f1";
    const alpha = i === 0 ? 1 : (major ? 0.55 : 0.29) * (1 - (i / 33) ** 2);
    ticks.push(
      `<path d="M${357 - length} 0h${length}" transform="rotate(${angle})" stroke="${color}" stroke-width="${i === 0 ? 2.7 : major ? 1.8 : 1.35}" stroke-linecap="round" opacity="${alpha}"/>`,
    );
  }
  ticks.push('<path d="M318 -7L306 0l12 7Z" fill="var(--gold)"/></g>');
}
dial.innerHTML = ticks.join("");
const nodes = Array.from({ length: 11 }, () => {
  const node = document.createElement("div");
  node.className = "word";
  node.dir = "auto";
  words.append(node);
  return node;
});
const positions = [0, 96, 162, 215, 257, 293],
  scales = [1.24, 0.614, 0.483, 0.39, 0.32, 0.27],
  alpha = [1, 0.78, 0.48, 0.28, 0.13, 0];
let last = -1,
  lastList,
  lastHeight,
  lastFont;
const varied = (values, i) => (i < 0 ? -values[-i] : values[i]);
export function draw(list, index, direction, settings, ms) {
  const { width, height } = wheel.getBoundingClientRect();
  const animate =
    direction &&
    list === lastList &&
    Math.abs(last - index) === 1 &&
    settings.motion &&
    lastHeight === height;
  const font =
    settings.font === "Serif"
      ? "'Source Serif',Georgia,serif"
      : "'DM Sans',sans-serif";
  if (lastFont !== font) {
    wheel.style.setProperty("--reader", font);
    lastFont = font;
  }
  const ratio = height / width,
    phone = ratio > 1,
    span = phone ? 1.05 : 1;
  // Each node stays with its word as it rolls through the central reading line.
  for (let offset = -5; offset <= 5; offset++) {
    const at = index + offset,
      node = nodes[(at + 11) % 11];
    if (at < 0 || at >= list.length) {
      node.hidden = true;
      node.classList.remove("current");
      continue;
    }
    node.hidden = false;
    node.dataset.offset = offset;
    if (node.textContent !== list[at]) node.textContent = list[at];
  }
  const widths = nodes.map((n) => n.offsetWidth);
  for (let offset = -5; offset <= 5; offset++) {
    const at = index + offset,
      key = (at + 11) % 11,
      node = nodes[key],
      abs = Math.abs(offset);
    if (node.hidden) continue;
    const prev = offset + direction,
      animating = animate && Math.abs(prev) <= 5;
    const style = (i) => {
      const multiplier = settings.centerSize / 100;
      // Open the wheel slightly around enlarged words, tapering toward the rim.
      const space =
        (Math.max(0, multiplier - 1) * width * 0.055 * (5 - Math.abs(i))) / 4;
      const y = (varied(positions, i) * height) / 600 + Math.sign(i) * space;
      const scale = Math.min(
        scales[Math.abs(i)] * span * settings.size * (i === 0 ? multiplier : 1),
        (width * (0.71 - 0.025 * Math.abs(i))) / Math.max(widths[key], 1),
      );
      return {
        transform: `translate(-50%,-50%) translateY(${y}px) scale(${scale})`,
        opacity: alpha[Math.abs(i)],
      };
    };
    node.getAnimations().forEach((a) => a.cancel());
    node.classList.toggle("current", abs === 0);
    const target = style(offset);
    Object.assign(node.style, target);
    if (animating)
      node.animate([style(prev), target], {
        duration: Math.min(175, ms * 0.54),
        easing: "cubic-bezier(.22,.65,.32,1)",
      });
  }
  last = index;
  lastList = list;
  lastHeight = height;
}
