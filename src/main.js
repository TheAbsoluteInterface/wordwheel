import {
  createElement,
  LibraryBig,
  Keyboard,
  Settings,
  CircleUserRound,
  FolderOpen,
  BookOpen,
  ChevronDown,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Play,
  Pause,
  Minus,
  Plus,
  Maximize,
  Minimize,
  X,
  Check,
  Trash2,
  Download,
} from "lucide";
import { parseEpub } from "./epub.js";
import { draw } from "./wheel.js";
import { drawFlow, stopFlow, rebuildTime } from "./spiral.js";
import { apply, prepare, appearanceControls } from "./appearance.js";
import * as store from "./storage.js";

const icons = {
  LibraryBig,
  Keyboard,
  Settings,
  CircleUserRound,
  FolderOpen,
  BookOpen,
  ChevronDown,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Play,
  Pause,
  Minus,
  Plus,
  Maximize,
  Minimize,
  X,
  Check,
  Trash2,
  Download,
};
const $ = (id) => document.getElementById(id);
const icon = (name) => createElement(icons[name], { "aria-hidden": true });
for (const i of document.querySelectorAll("[data-icon]"))
  i.replaceWith(icon(i.dataset.icon));
const panel = $("panel"),
  content = $("content");
let profile,
  book,
  alice,
  chapter = 0,
  index = 0,
  words = [],
  total = 0,
  playing = false,
  timer,
  noticeTimer,
  coverUrl,
  busy = false,
  persistent = true;
function notice(message) {
  $("notice").textContent = message;
  $("notice").hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => ($("notice").hidden = true), 4100);
}
function storageError() {
  if (persistent)
    notice(
      "Browser storage unavailable. Your reading position and imports may not be saved.",
    );
  persistent = false;
}
const savePreferences = () => {
  if (persistent) store.saveProfile(profile).catch(storageError);
};
const savePosition = () => {
  if (persistent)
    store.mark(profile, book, chapter, index, total).catch(storageError);
};
function split(text) {
  if (
    Intl.Segmenter &&
    /[\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f]{4}/u.test(text)
  ) {
    const out = [];
    for (const { segment, isWordLike } of new Intl.Segmenter(undefined, {
      granularity: "word",
    }).segment(text)) {
      if (isWordLike) out.push(segment);
      else if (out.length) out[out.length - 1] += segment.trim();
    }
    if (out.length) return out;
  }
  return text.split(/\s+/u);
}
// Counts are computed once for whole-book mode. Only nearby chapters are
// retained as token arrays, including words just across section boundaries.
let lengths,
  offsets,
  neighbors = new Map(),
  regrowUntil = 0;
function bookRange() {
  if (!lengths) {
    lengths = book.chapters.map((ch, i) =>
      i === chapter ? total : split(ch.text).length,
    );
    offsets = [0];
    for (const n of lengths) offsets.push(offsets.at(-1) + n);
  }
  return { at: offsets[chapter] + index, count: offsets.at(-1) };
}
function wordAt(delta) {
  let i = chapter,
    n = index + delta;
  if (n >= 0 && n < total) return words[n];
  if (profile.scope !== "book") return;
  while (n < 0 && i > 0) n += lengths[--i];
  while (i < lengths.length && n >= lengths[i]) n -= lengths[i++];
  if (n < 0 || i === lengths.length) return;
  if (!neighbors.has(i)) neighbors.set(i, split(book.chapters[i].text));
  return neighbors.get(i)[n];
}
function showBook(next, mark) {
  lengths = null;
  neighbors.clear();
  pause();
  book = next;
  profile.book = book.id;
  savePreferences();
  $("title").textContent = book.title;
  if (coverUrl) URL.revokeObjectURL(coverUrl);
  coverUrl =
    book.cover instanceof Blob ? URL.createObjectURL(book.cover) : null;
  $("cover").hidden = !book.cover;
  $("coverFallback").hidden = !!book.cover;
  if (book.cover) $("cover").src = coverUrl || book.cover;
  else $("cover").removeAttribute("src");
  $("cover").onerror = () => {
    $("cover").hidden = true;
    $("coverFallback").hidden = false;
  };
  document.title = `${book.title} · Wordwheel`;
  setChapter(mark?.chapter || 0, mark?.word ?? (book.id === "alice" ? 902 : 0));
}
async function loadBook(id) {
  const p = profile;
  const next = id === alice.id ? alice : await store.getBook(p, id);
  const mark = persistent ? await store.getMark(p, next?.id || "alice") : null;
  if (p === profile) showBook(next || alice, mark);
}
async function switchProfile(p) {
  pause();
  profile = p;
  await prepare(p, persistent);
  if (p !== profile) return;
  apply(p);
  if (persistent) store.activate(p);
  $("profiles").title = `${p.name} · Local profiles`;
  $("profiles").replaceChildren(
    p.id === "guest"
      ? icon("CircleUserRound")
      : el("span", Array.from(p.name)[0]),
  );
  await loadBook(p.book);
  panel.close();
}
function setChapter(n, at = 0, direction = 0, rebuild = false) {
  neighbors.clear();
  chapter = n;
  words = split(book.chapters[n].text);
  total = words.length;
  $("chapter").textContent = `Ch. ${chapter + 1} · ${book.chapters[n].name}`;
  $("seek").max = total - 1;
  index = Math.min(at, total - 1);
  render(direction, rebuild);
  savePosition();
}
function drawSingle() {
  const word = $("singleWord");
  word.textContent = words[index];
  word.style.fontFamily =
    profile.font === "Serif"
      ? '"Source Serif", Georgia, serif'
      : '"DM Sans", sans-serif';
  word.style.color = profile.ink;
  word.style.fontSize = `${(Math.min(138, innerWidth * 0.115, innerHeight * 0.16) * profile.size * profile.centerSize) / 100}px`;
  // Fit long words to one line with no transition between sizes or positions.
  const scale = Math.min(
    1,
    ($("stage").clientWidth * 0.9) / Math.max(1, word.offsetWidth),
  );
  word.style.transform = `translate(-50%, -50%) scale(${scale})`;
}
function render(dir = 0, rebuild = false) {
  if (!book) return;
  $("focusDot").hidden = !profile.focusDot;
  if (profile.version === 3) {
    stopFlow();
    drawSingle();
  } else if (profile.version === 2) {
    const range =
      profile.scope === "book" ? bookRange() : { at: index, count: total };
    const grow = rebuild && profile.motion && range.count > 1;
    if (grow && playing) regrowUntil = performance.now() + rebuildTime;
    drawFlow({
      ...range,
      wordAt,
      settings: profile,
      ms: duration(),
      direction: dir,
      rebuild: grow,
    });
  } else {
    stopFlow();
    draw(words, index, dir, profile, duration());
  }
  $("rate").textContent = profile.rate;
  const pct = total === 1 ? 100 : (index / (total - 1)) * 100;
  $("seek").value = index;
  $("seek").style.setProperty("--pos", `${pct}%`);
  $("seek").setAttribute("aria-valuetext", `Word ${index + 1} of ${total}`);
  $("seek").title = `Chapter ${chapter + 1} · Word ${index + 1} of ${total}`;
  $("percent").textContent = `${Math.round(pct)}%`;
  const left = (total - index - 1) / profile.rate;
  $("remaining").textContent =
    left === 0
      ? "End of chapter"
      : left < 1
        ? "<1 min left"
        : `${Math.ceil(left)} min left`;
}
function move(n) {
  const to = index + n;
  if (to >= total && chapter + 1 < book.chapters.length)
    setChapter(
      chapter + 1,
      to - total,
      profile.version === 2 && profile.scope === "book" ? 1 : 0,
      profile.scope === "chapter",
    );
  else if (to < 0 && chapter > 0) {
    const previous = split(book.chapters[chapter - 1].text);
    setChapter(chapter - 1, Math.max(0, previous.length + to));
  } else {
    index = Math.max(0, Math.min(total - 1, to));
    render(Math.sign(n));
    savePosition();
  }
}
function duration() {
  const word = words[index],
    base = 60000 / profile.rate;
  if (!profile.pauses) return base;
  return (
    base *
    (/[.!?…。！？][”’"')]*$/u.test(word)
      ? 1.85
      : /[,;:，、]$/.test(word)
        ? 1.35
        : 1)
  );
}
function pause() {
  regrowUntil = 0;
  if (!playing) return;
  clearTimeout(timer);
  playing = false;
  document.body.classList.remove("reading");
  $("play").replaceChildren(icon("Play"));
  $("play").classList.remove("playing");
  $("play").ariaLabel = "Play";
  $("play").title = "Play (Space)";
}
const end = () => chapter === book.chapters.length - 1 && index === total - 1;
function schedule() {
  if (!playing) return;
  clearTimeout(timer);
  timer = setTimeout(
    () => {
      if (end()) {
        pause();
        notice("You’ve reached the end of the book.");
        return;
      }
      move(1);
      schedule();
    },
    duration() + Math.max(0, regrowUntil - performance.now()),
  );
}
function toggle() {
  if (!book || busy) return;
  if (playing) return pause();
  playing = true;
  document.body.classList.add("reading");
  if (end()) setChapter(0, 0, 0, true);
  $("play").replaceChildren(icon("Pause"));
  $("play").classList.add("playing");
  $("play").ariaLabel = "Pause";
  $("play").title = "Pause (Space)";
  schedule();
}
function speed(delta) {
  profile.rate = Math.max(50, Math.min(1200, profile.rate + delta));
  render();
  schedule();
  savePreferences();
}
function step(delta) {
  if (book && !busy) {
    pause();
    move(delta);
  }
}
$("play").onclick = toggle;
for (const b of document.querySelectorAll("[data-step]"))
  b.onclick = () => step(+b.dataset.step);
$("slower").onclick = () => speed(-25);
$("faster").onclick = () => speed(25);
$("seek").oninput = (e) => {
  pause();
  index = +e.target.value;
  render();
  savePosition();
};
$("fullscreen").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    notice("Fullscreen is unavailable in this browser.");
  }
};
document.onfullscreenchange = () =>
  $("fullscreen").replaceChildren(
    icon(document.fullscreenElement ? "Minimize" : "Maximize"),
  );
window.addEventListener("resize", () => render());
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
window.addEventListener("pagehide", pause);
let wheelDelta = 0,
  wheelTime = 0,
  drag;
$("stage").onwheel = (e) => {
  if (e.ctrlKey || panel.open) return;
  e.preventDefault();
  if (e.timeStamp - wheelTime > 160) wheelDelta = 0;
  wheelTime = e.timeStamp;
  wheelDelta += e.deltaY * (e.deltaMode ? 30 : 1);
  if (Math.abs(wheelDelta) >= 46) {
    step(Math.sign(wheelDelta));
    wheelDelta = 0;
  }
};
$("stage").onpointerdown = (e) => {
  if (e.button !== 0) return;
  $("stage").setPointerCapture(e.pointerId);
  drag = { y: e.clientY, x: e.clientX, moved: false };
};
$("stage").onpointermove = (e) => {
  if (!drag) return;
  const horizontal =
    profile.version !== 1 &&
    Math.abs(drag.x - e.clientX) > Math.abs(drag.y - e.clientY);
  const diff = horizontal ? drag.x - e.clientX : drag.y - e.clientY,
    n = Math.trunc(diff / 36);
  if (n) {
    step(n);
    if (horizontal) drag.x -= n * 36;
    else drag.y -= n * 36;
    drag.moved = true;
  }
};
$("stage").onpointercancel = () => (drag = null);
$("stage").onpointerup = (e) => {
  if (!drag) return;
  const tap = !drag.moved && Math.abs(drag.y - e.clientY) < 10;
  drag = null;
  if (!tap) return;
  if (profile.version !== 1) return toggle();
  for (const word of document.querySelectorAll(".word:not([hidden])")) {
    const rect = word.getBoundingClientRect();
    if (
      e.clientY > rect.top &&
      e.clientY < rect.bottom &&
      !word.classList.contains("current")
    ) {
      step(Number(word.dataset.offset));
      return;
    }
  }
  toggle();
};
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function btn(text, fn, cls = "row") {
  const b = el("button", text, cls);
  b.onclick = fn;
  return b;
}
function iconButton(name, title, fn) {
  const b = btn("", fn, "icon");
  b.append(icon(name));
  b.title = title;
  b.ariaLabel = title;
  return b;
}
function modal(title, desc) {
  pause();
  $("heading").textContent = title;
  content.replaceChildren();
  if (desc) content.append(el("p", desc));
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}
$("close").onclick = () => panel.close();
panel.onclick = (e) => {
  const r = panel.getBoundingClientRect();
  if (
    e.target === panel &&
    (e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom)
  )
    panel.close();
};
$("chapters").onclick = () => {
  modal("Chapters", [book.title, book.author].filter(Boolean).join(" · "));
  book.chapters.forEach((ch, i) => {
    const b = btn(`${i + 1}. ${ch.name}`, () => {
      setChapter(i);
      panel.close();
    });
    if (i === chapter) {
      b.classList.add("selected");
      b.append(icon("Check"));
    }
    content.append(b);
  });
  content.querySelector(".selected")?.scrollIntoView({ block: "center" });
};
$("shortcuts").onclick = () => {
  modal("Keyboard shortcuts");
  for (const [label, key] of [
    ["Play or pause", "Space"],
    ["Previous / next word", "←  →"],
    ["Jump 10 words", "Shift + ←  →"],
    ["Change speed", "↑  ↓"],
    ["Start of chapter", "Home"],
    ["Open EPUB", "O"],
    ["Library", "L"],
    ["Fullscreen", "F"],
    ["Shortcuts", "?"],
  ]) {
    const row = el("div", label, "row");
    row.append(el("kbd", key));
    content.append(row);
  }
};
$("version").onchange = (e) => {
  if (!book || busy) return;
  pause();
  profile.version = Number(e.target.value);
  e.target.blur();
  apply(profile);
  savePreferences();
  render(0, profile.version === 2);
};
function preferences(focusSpeed) {
  modal("Reading settings");
  const grid = el("div", null, "preferences");
  const reading = el("section");
  grid.append(reading);
  content.append(grid);
  const setting = (label, key, opts, parent = reading) => {
    const row = el("label", label, "row"),
      input = el(Array.isArray(opts) ? "select" : "input");
    if (opts === "rate") {
      input.type = "number";
      input.min = 50;
      input.max = 1200;
      input.value = profile.rate;
      input.onchange = () => {
        speed(Math.round(Number(input.value)) - profile.rate);
        input.value = profile.rate;
      };
    } else if (opts) {
      for (const [name, value] of opts)
        input.add(new Option(name, value, false, profile[key] === value));
    } else {
      input.type = "checkbox";
      input.checked = profile[key];
    }
    if (opts !== "rate")
      input.onchange = () => {
        profile[key] = !opts
          ? input.checked
          : key === "size"
            ? Number(input.value)
            : input.value;
        savePreferences();
        render();
      };
    row.append(input);
    parent.append(row);
    return input;
  };
  const rate = setting("Words per minute", "rate", "rate");
  setting("Reading font", "font", [
    ["Serif", "Serif"],
    ["Sans serif", "Sans"],
  ]);
  setting("Word size", "size", [
    ["Small", 0.82],
    ["Medium", 1],
    ["Large", 1.16],
  ]);
  const focusRow = el("label", "Center word size", "row focusSize");
  const slider = el("input"),
    percent = el("span");
  Object.assign(slider, {
    type: "range",
    min: 40,
    max: 200,
    step: 5,
    value: profile.centerSize,
    id: "centerSize",
    ariaLabel: "Center word size",
  });
  function showPercent() {
    percent.textContent = `${slider.value}%`;
    slider.setAttribute("aria-valuetext", percent.textContent);
    slider.style.setProperty(
      "--pos",
      `${(100 * (slider.value - slider.min)) / (slider.max - slider.min)}%`,
    );
  }
  slider.oninput = () => {
    profile.centerSize = Number(slider.value);
    showPercent();
    savePreferences();
    render();
  };
  showPercent();
  focusRow.append(slider, percent);
  reading.append(focusRow);
  setting("Red focus dot", "focusDot");
  if (profile.version !== 3)
    setting(
      profile.version === 2 ? "Spiral animation" : "Wheel animation",
      "motion",
    );
  setting("Slow for punctuation", "pauses");
  if (profile.version !== 1) {
    const visuals = el("section");
    grid.append(visuals);
    if (profile.version === 2) {
      setting(
        "Spiral covers",
        "scope",
        [
          ["Chapter", "chapter"],
          ["Entire book", "book"],
        ],
        visuals,
      );
      setting(
        "Word exit",
        "exit",
        [
          ["Fade away", "fade"],
          ["Off screen", "slide"],
        ],
        visuals,
      );
    }
    appearanceControls(visuals, profile, () => {
      savePreferences();
      render();
    });
  }
  content.append(btn("Done", () => panel.close(), "primary"));
  if (focusSpeed) {
    rate.focus();
    rate.select();
  }
}
$("settings").onclick = () => preferences(false);
$("speed").onclick = () => preferences(true);
async function profiles() {
  if (!persistent)
    return notice("Enable browser storage to use local profiles.");
  const list = await store.getProfiles();
  modal(
    "Local profiles",
    "No password needed. Books and progress stay in this browser on this device. Anyone using this browser can switch profiles. Clearing site data removes them.",
  );
  for (const p of list) {
    const row = el("div", null, "row"),
      b = btn(p.name, () => switchProfile(p), "");
    row.append(b);
    if (p.id === profile.id) {
      row.classList.add("selected");
      row.append(icon("Check"));
    }
    if (p.id !== "guest")
      row.append(
        iconButton("Trash2", "Delete profile", async () => {
          if (
            !confirm(
              `Delete ${p.name} and all their books and progress from this browser?`,
            )
          )
            return;
          if (p.id === profile.id)
            await switchProfile(list.find((x) => x.id === "guest"));
          await store.remove(p);
          await profiles();
        }),
      );
    content.append(row);
  }
  const form = el("form"),
    input = el("input");
  input.type = "text";
  input.placeholder = "New profile name";
  input.ariaLabel = input.placeholder;
  input.maxLength = 30;
  input.required = true;
  const create = btn("Create", null, "primary");
  form.append(input, create);
  content.append(form);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const name = input.value.trim();
    if (
      !name ||
      list.some((p) => p.name.toLowerCase() === name.toLowerCase())
    ) {
      input.setCustomValidity("Choose a different profile name.");
      input.reportValidity();
      return;
    }
    create.disabled = true;
    try {
      const p = store.makeProfile(name);
      await store.saveProfile(p);
      await switchProfile(p);
      notice(`Reading as ${name}`);
    } catch {
      panel.close();
      storageError();
    }
  };
  input.oninput = () => input.setCustomValidity("");
}
$("profiles").onclick = profiles;
async function library() {
  if (!persistent)
    return notice("Enable browser storage to keep a local library.");
  const entries = await store.getShelf(profile);
  modal("Library", `${profile.name} · Saved in this browser only`);
  for (const item of entries.sort((a, b) => b.updated - a.updated)) {
    const row = el("div", null, "row"),
      b = btn(
        item.title,
        async () => {
          await loadBook(item.id);
          panel.close();
        },
        "",
      );
    b.append(
      el(
        "small",
        `Ch. ${item.chapter + 1} · Word ${item.word + 1} of ${item.total}`,
      ),
    );
    row.append(b);
    if (book.id === item.id) row.classList.add("selected");
    if (item.id !== "alice")
      row.append(
        iconButton("Download", "Download original EPUB", async () => {
          const { file } = await store.getBook(profile, item.id);
          const a = el("a");
          a.href = URL.createObjectURL(file);
          a.download = file.name;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        }),
        iconButton("Trash2", "Remove book", async () => {
          if (
            !confirm(`Remove ${item.title} and its progress from this browser?`)
          )
            return;
          if (book.id === item.id) await loadBook("alice");
          await store.remove(profile, item.id);
          await library();
        }),
      );
    content.append(row);
  }
  content.append(
    btn(
      "Open EPUB",
      () => {
        panel.close();
        $("open").click();
      },
      "primary",
    ),
  );
}
$("library").onclick = library;
async function openFile(file) {
  if (!file || busy) return;
  pause();
  panel.close();
  if (!/\.epub$/i.test(file.name) && file.type !== "application/epub+zip")
    return notice("Please choose an .epub file.");
  busy = true;
  document.querySelector("header").inert = true;
  document.querySelector("footer").inert = true;
  notice("Opening EPUB…");
  try {
    const next = await parseEpub(file);
    let mark;
    if (persistent) {
      try {
        mark = await store.getMark(profile, next.id);
        await store.addBook(profile, next);
      } catch {
        notice(
          "Not enough local storage to save this EPUB. Free up space and try again.",
        );
        return;
      }
    }
    showBook(next, mark);
    notice(
      !persistent
        ? "Opened without saving. Browser storage is unavailable."
        : mark
          ? "Resumed where you left off"
          : `Saved to ${profile.name}’s library`,
    );
  } catch (err) {
    notice(
      /^(No readable|Please use|The uncompressed|Invalid EPUB)/.test(
        err.message,
      )
        ? err.message
        : "Couldn’t read this book. Try a valid, DRM-free EPUB.",
    );
  } finally {
    busy = false;
    document.querySelector("header").inert = false;
    document.querySelector("footer").inert = false;
  }
}
$("open").onclick = () => {
  pause();
  $("file").click();
};
$("file").onchange = (e) => {
  openFile(e.target.files[0]);
  e.target.value = "";
};
window.ondragover = (e) => {
  e.preventDefault();
  if (e.dataTransfer.types.includes("Files")) $("drop").hidden = false;
};
window.ondragleave = (e) => {
  if (!e.relatedTarget) $("drop").hidden = true;
};
window.ondrop = (e) => {
  e.preventDefault();
  $("drop").hidden = true;
  openFile(e.dataTransfer.files[0]);
};
window.onkeydown = (e) => {
  if (panel.open || busy || !book || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target === $("version")) return;
  const key = e.key.toLowerCase();
  if (key === "escape" && profile.version === 3) return pause();
  if (
    key === " " &&
    e.target.matches("button:focus-visible") &&
    e.target !== $("play")
  )
    return;
  const commands = {
    " ": () => {
      if (!e.repeat) toggle();
    },
    arrowleft: () => step(e.shiftKey ? -10 : -1),
    arrowright: () => step(e.shiftKey ? 10 : 1),
    arrowup: () => speed(25),
    arrowdown: () => speed(-25),
    home: () => {
      pause();
      setChapter(chapter);
    },
    f: () => $("fullscreen").click(),
    o: () => $("open").click(),
    l: library,
    "?": () => $("shortcuts").click(),
  };
  if (Object.hasOwn(commands, key)) {
    e.preventDefault();
    commands[key]();
  }
};
async function init() {
  alice = await fetch("./alice.json").then((res) => res.json());
  try {
    await switchProfile(await store.start());
  } catch {
    storageError();
    profile = store.makeProfile("Guest", "guest");
    await prepare(profile, false);
    apply(profile);
    showBook(alice);
  }
  await Promise.all([
    document.fonts.load('450 100px "Source Serif"'),
    document.fonts.ready,
  ]);
  render();
}
init().catch(() =>
  notice("Couldn’t load the reader. Refresh the page to try again."),
);
