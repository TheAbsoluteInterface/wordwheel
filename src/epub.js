import { unzipSync, strFromU8 } from "fflate";

const all = (xml, tag) => Array.from(xml.getElementsByTagNameNS("*", tag));
const first = (xml, tag) => all(xml, tag)[0];
const clean = (str) => str.replace(/\s+/gu, " ").trim();
const resolve = (base, href) => {
  const url = new URL(href, "https://epub.invalid/" + base);
  return url.origin === "https://epub.invalid"
    ? decodeURIComponent(url.pathname.slice(1))
    : "";
};
const types = {
  "image/png": 1,
  "image/jpeg": 1,
  "image/webp": 1,
  "image/gif": 1,
};

// Read the package spine, not the ZIP order. Never insert book markup into the page.
export async function parseEpub(file) {
  if (file.size > 100 * 1024 * 1024)
    throw Error("Please use an EPUB smaller than 100 MB.");
  const raw = new Uint8Array(await file.arrayBuffer());
  const id = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", raw)),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
  let total = 0;
  const extract = (filter) =>
    unzipSync(raw, {
      filter: (entry) => {
        if (!filter(entry.name)) return false;
        total += entry.originalSize;
        if (total > 64 * 1024 * 1024 || entry.originalSize > 16 * 1024 * 1024)
          throw Error("The uncompressed contents are too large to read.");
        return true;
      },
    });
  const xml = (data) => {
    if (!data) throw Error("Missing EPUB content.");
    const text = strFromU8(data).replace(
      /&(?:nbsp|mdash|ndash|lsquo|rsquo|ldquo|rdquo|hellip|shy);/g,
      (s) =>
        ({
          "&nbsp;": " ",
          "&mdash;": "—",
          "&ndash;": "–",
          "&lsquo;": "‘",
          "&rsquo;": "’",
          "&ldquo;": "“",
          "&rdquo;": "”",
          "&hellip;": "…",
          "&shy;": "",
        })[s],
    );
    const doc = new DOMParser().parseFromString(text, "application/xml");
    if (first(doc, "parsererror"))
      throw Error(
        "Invalid EPUB markup. Please try a different, DRM-free EPUB.",
      );
    return doc;
  };
  const container = "META-INF/container.xml";
  const opfPath = first(
    xml(extract((n) => n === container)[container]),
    "rootfile",
  ).getAttribute("full-path");
  const opf = xml(extract((n) => n === opfPath)[opfPath]);
  const items = new Map(
    all(opf, "item").map((item) => [
      item.id,
      {
        name: resolve(opfPath, item.getAttribute("href")),
        type: item.getAttribute("media-type"),
        props: (item.getAttribute("properties") || "").split(/\s+/),
      },
    ]),
  );
  const meta = first(opf, "metadata");
  const title =
    clean(first(meta, "title")?.textContent || "") ||
    file.name.replace(/\.epub$/i, "");
  const author = clean(first(meta, "creator")?.textContent || "");
  const coverId = all(meta, "meta")
    .find((el) => el.getAttribute("name") === "cover")
    ?.getAttribute("content");
  const coverItem =
    items.get(coverId) ||
    Array.from(items.values()).find((it) => it.props.includes("cover-image"));
  const spine = all(opf, "itemref")
    .filter((el) => el.getAttribute("linear") !== "no")
    .map((el) => items.get(el.getAttribute("idref")))
    .filter((it) => it && /html/i.test(it.type) && !it.props.includes("nav"));
  const needed = new Set(spine.map((it) => it.name));
  if (coverItem && Object.hasOwn(types, coverItem.type))
    needed.add(coverItem.name);
  const data = extract((n) => needed.has(n));
  const cover =
    coverItem && data[coverItem.name] && Object.hasOwn(types, coverItem.type)
      ? new Blob([data[coverItem.name]], { type: coverItem.type })
      : null;
  const chapters = [];
  for (const item of spine) {
    const doc = xml(data[item.name]),
      body = first(doc, "body");
    if (!body) continue;
    for (const tag of [
      "script",
      "style",
      "svg",
      "noscript",
      "nav",
      "audio",
      "video",
    ])
      all(body, tag).forEach((node) => node.remove());
    const heading = body.querySelector("h1,h2,h3,h4");
    for (const el of body.querySelectorAll(
      "br,p,div,h1,h2,h3,h4,h5,h6,li,blockquote,tr,td,section,aside,hr",
    ))
      el.after(" ");
    const text = clean(body.textContent.replace(/[\u00ad\u200b]/gu, ""));
    if (!text) continue;
    let name = clean(
      heading?.textContent || first(doc, "title")?.textContent || "",
    );
    if (!name || name === title) name = `Section ${chapters.length + 1}`;
    chapters.push({ name: name.slice(0, 160), text });
  }
  if (!chapters.length)
    throw Error("No readable text found. Use a DRM-free, text-based EPUB.");
  return { title, author, id, chapters, cover, file };
}
