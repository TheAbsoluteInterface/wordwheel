import { openDB } from "idb";
const active = "wordwheel:active";
const userKey = (id) => `wordwheel:profile:${id}`;
const shelfKey = (p, id = "") => `wordwheel:mark:${p.id}:${id}`;
const read = (key) => JSON.parse(localStorage.getItem(key));
const list = (prefix) =>
  Object.keys(localStorage).filter((k) => k.startsWith(prefix));
let db;
export function makeProfile(name = "Guest", id = crypto.randomUUID()) {
  return {
    name,
    id,
    book: "alice",
    rate: 300,
    size: 1,
    font: "Serif",
    motion: !matchMedia("(prefers-reduced-motion: reduce)").matches,
    pauses: true,
  };
}
export async function start() {
  db = await openDB("wordwheel-local", 1, {
    upgrade(d) {
      d.createObjectStore("books");
    },
  });
  let guest = read(userKey("guest"));
  if (!guest) {
    guest = makeProfile("Guest", "guest");
    await saveProfile(guest);
  }
  return read(userKey(localStorage.getItem(active))) || guest;
}
export async function saveProfile(p) {
  localStorage.setItem(userKey(p.id), JSON.stringify(p));
}
export function activate(p) {
  localStorage.setItem(active, p.id);
}
export const getProfiles = () =>
  list(userKey(""))
    .map(read)
    .sort((a, b) =>
      a.id === "guest"
        ? -1
        : b.id === "guest"
          ? 1
          : a.name.localeCompare(b.name),
    );
export const getBook = (p, id) => db.get("books", [p.id, id]);
export const getMark = (p, id) => read(shelfKey(p, id));
export const getShelf = (p) => list(shelfKey(p)).map(read);
// Keep tiny checkpoints synchronous so a tab can close immediately after a word change.
export async function mark(p, book, chapter, word, total) {
  localStorage.setItem(
    shelfKey(p, book.id),
    JSON.stringify({
      id: book.id,
      title: book.title,
      author: book.author,
      chapter,
      word,
      total,
      updated: Date.now(),
    }),
  );
}
export function addBook(p, book) {
  return db.put("books", book, [p.id, book.id]);
}
export async function remove(p, id) {
  if (id) {
    await db.delete("books", [p.id, id]);
    localStorage.removeItem(shelfKey(p, id));
  } else {
    await db.delete("books", IDBKeyRange.bound([p.id], [p.id, []]));
    for (const key of list(shelfKey(p))) localStorage.removeItem(key);
    localStorage.removeItem(userKey(p.id));
  }
}

// Store uploaded backgrounds under a separate key prefix, so that deleting a
// profile clears its books and photos together, without changing the V1 schema.
export const putPhoto = (p, id, file) =>
  db.put("books", file, [p.id, `photo:${id}`]);
export const removePhoto = (p, id) => db.delete("books", [p.id, `photo:${id}`]);
export async function photos(p) {
  const tx = db.transaction("books");
  const results = [];
  let c = await tx.store.openCursor(
    IDBKeyRange.bound([p.id, "photo:"], [p.id, "photo;"], false, true),
  );
  while (c) {
    results.push([c.key[1].slice(6), c.value]);
    c = await c.continue();
  }
  return results;
}
