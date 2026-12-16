import * as store from "./storage.js";
const $ = (id) => document.getElementById(id);
const urls = new Map();
const defaults = {
  scope: "chapter",
  exit: "fade",
  backdrop: "color",
  paper: "#000000",
  ink: "#ffffff",
  thread: "#ffffff",
  shade: 45,
  centerSize: 100,
  focusDot: false,
};
const themes = [
  ["Black", "#000000", "#ffffff", "#ffffff"],
  ["Paper", "#f6f1e5", "#26201b", "#765a3e"],
  ["Midnight", "#0c1021", "#ffda9b", "#e8b577"],
  ["Iris", "#170f26", "#efe6ff", "#b89cf3"],
];
let owner;
export async function prepare(p, persistent) {
  // Keep the selected view for profiles created before the dropdown.
  p.version ??= p.v2 ? 2 : 1;
  delete p.v2;
  for (const [key, value] of Object.entries(defaults)) p[key] ??= value;
  owner = p;
  for (const url of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
  if (persistent) {
    const images = await store.photos(p);
    if (owner === p)
      for (const [id, file] of images) urls.set(id, URL.createObjectURL(file));
  }
}
function brightness(hex) {
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((v) => parseInt(v, 16));
  return 0.299 * r + 0.587 * g + 0.114 * b;
}
export function apply(p) {
  const { version, backdrop } = p;
  const custom = version !== 1;
  const photo = urls.get(backdrop);
  const dusk = backdrop === "dusk";
  const body = document.body;
  body.classList.toggle("customReader", custom);
  body.classList.toggle("singleMode", version === 3);
  body.classList.toggle(
    "pale",
    custom && !photo && !dusk && brightness(p.paper) > 160,
  );
  body.classList.toggle("pictured", custom && !!photo);
  body.style.setProperty("--paper", p.paper);
  body.style.setProperty("--shade", p.shade / 100);
  $("scene").hidden = custom && !dusk;
  $("photo").hidden = !custom || !photo;
  $("photo").style.backgroundImage = photo ? `url('${photo}')` : "none";
  $("wheel").hidden = version !== 1;
  $("flow").hidden = version !== 2;
  $("singleWord").hidden = version !== 3;
  $("stage").ariaLabel = [
    "Word wheel",
    "Word spiral",
    "Single word. Tap or press Space to play or pause.",
  ][version - 1];
  $("version").value = version;
  $("versionLabel").textContent = `V${version}`;
  $("settings").title =
    version === 2 ? "Spiral and reading settings" : "Reading settings";
  document.querySelector("meta[name=theme-color]").content =
    custom && !dusk && !photo ? p.paper : "#090e1f";
}
function element(tag, text, cls) {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
export function appearanceControls(parent, p, save) {
  const area = element("div", null, "appearance");
  parent.append(area);
  const update = () => {
    apply(p);
    save();
  };
  function pick(changes) {
    Object.assign(p, changes);
    update();
    populate();
  }
  function choice(title, label, fn, selected) {
    const button = element("button", label, "choice");
    button.title = title;
    button.ariaLabel = title;
    button.setAttribute("aria-pressed", selected);
    button.onclick = fn;
    return button;
  }
  function populate() {
    area.replaceChildren();
    const palette = element("div", null, "swatches");
    for (const [name, paper, ink, thread] of themes) {
      const b = choice(
        name,
        "Aa",
        () => pick({ paper, ink, thread, backdrop: "color" }),
        p.backdrop === "color" &&
          paper === p.paper &&
          ink === p.ink &&
          thread === p.thread,
      );
      b.style.background = paper;
      b.style.color = ink;
      palette.append(b);
    }
    const moon = choice(
      "V1 moonlit landscape",
      "V1",
      () => pick({ backdrop: "dusk", ink: "#ffffff", thread: "#ffda9b" }),
      p.backdrop === "dusk",
    );
    moon.classList.add("moonChoice");
    palette.append(moon);
    area.append(element("h3", "Background"), palette);
    const colors = element("div", null, "colors");
    for (const [key, name] of [
      ["paper", "Background"],
      ["ink", "Words"],
      ["thread", "Spiral"],
    ]) {
      if (key === "thread" && p.version === 3) continue;
      const label = element("label", name),
        input = element("input");
      input.type = "color";
      input.value = p[key];
      input.ariaLabel = name + " color";
      input.oninput = () => {
        p[key] = input.value;
        if (key === "paper") p.backdrop = "color";
        update();
      };
      input.onchange = populate;
      label.prepend(input);
      colors.append(label);
    }
    area.append(colors);
    const photos = element("div", null, "photos");
    for (const [id, url] of urls) {
      const shell = element("div");
      const pic = choice(
        "Use saved image",
        "",
        () => pick({ backdrop: id }),
        p.backdrop === id,
      );
      pic.style.backgroundImage = `url('${url}')`;
      const del = element("button", "×", "deletePhoto");
      del.ariaLabel = "Remove saved image";
      del.title = del.ariaLabel;
      del.onclick = async () => {
        if (!confirm("Remove this background image from this profile?")) return;
        await store.removePhoto(p, id);
        URL.revokeObjectURL(url);
        urls.delete(id);
        pick(p.backdrop === id ? { backdrop: "color" } : {});
      };
      shell.append(pic, del);
      photos.append(shell);
    }
    const input = element("input");
    input.type = "file";
    input.hidden = true;
    input.id = "imageFile";
    input.accept = "image/png,image/jpeg,image/webp,image/avif,image/gif";
    const add = element("button", "＋ Add image", "addPhoto");
    add.onclick = () => input.click();
    const err = element("small");
    err.role = "alert";
    input.onchange = async () => {
      const file = input.files[0];
      input.value = "";
      if (!file) return;
      if (
        !/^image\/(png|jpeg|webp|avif|gif)$/.test(file.type) ||
        file.size > 20 * 1024 * 1024
      ) {
        err.textContent = "Choose a PNG, JPEG, WebP, AVIF or GIF up to 20 MB.";
        return;
      }
      const url = URL.createObjectURL(file),
        id = crypto.randomUUID();
      add.disabled = true;
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        await store.putPhoto(p, id, file);
        if (owner !== p) {
          URL.revokeObjectURL(url);
          return;
        }
        urls.set(id, url);
        pick({ backdrop: id });
      } catch {
        URL.revokeObjectURL(url);
        err.textContent =
          "Could not save this image. Try another file or check browser storage.";
      } finally {
        add.disabled = false;
      }
    };
    photos.append(add, input);
    area.append(photos, err);
    if (urls.has(p.backdrop)) {
      const label = element("label", "Dim image", "dimmer"),
        dim = element("input");
      dim.type = "range";
      dim.max = 100;
      dim.value = p.shade;
      dim.style.setProperty("--pos", `${p.shade}%`);
      dim.oninput = () => {
        p.shade = +dim.value;
        dim.style.setProperty("--pos", `${p.shade}%`);
        update();
      };
      label.append(dim);
      area.append(label);
    }
  }
  populate();
}
