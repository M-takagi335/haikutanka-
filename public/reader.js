export const filters = { all: "すべて", verse: "和歌・短歌", haiku: "俳句" };
const storageKey = "wakamekuri.v1";
const validFilter = (value) => Object.hasOwn(filters, value) ? value : "all";
const isObject = (value) => value && typeof value === "object" && !Array.isArray(value);

export function loadState(storage, poems) {
  let saved;
  try { saved = JSON.parse(storage.getItem(storageKey)); } catch { /* Start fresh. */ }
  saved = isObject(saved) ? saved : {};
  const known = (id) => typeof id === "string" && poems.has(id);
  const favorites = Object.fromEntries(Object.entries(isObject(saved.favorites) ? saved.favorites : {})
    .filter(([id, time]) => /^[a-z][a-z0-9-]*$/u.test(id) && Number.isFinite(time)));
  const readers = {};
  for (const [scope, value] of Object.entries(isObject(saved.readers) ? saved.readers : {})) {
    if (!/^(all|favorites):(all|verse|haiku)$/.test(scope) || !isObject(value)) continue;
    const history = Array.isArray(value.history)
      ? value.history.filter((entry) => isObject(entry) && known(entry.id)) : [];
    const originalIndex = Number.isInteger(value.index) ? value.index : 0;
    const index = Array.isArray(value.history)
      ? value.history.slice(0, Math.max(0, originalIndex)).filter((entry) => isObject(entry) && known(entry.id)).length : 0;
    readers[scope] = {
      history: history.map(({ id, detailed }) => ({ id, detailed: detailed === true })),
      index: Math.min(index, history.length - 1),
      seen: Array.isArray(value.seen) ? [...new Set(value.seen.filter(known))] : [],
      detail: value.detail === true && history[index]?.id === value.history?.[originalIndex]?.id,
    };
  }
  return {
    favorites, readers,
    filter: validFilter(saved.filter),
    favoriteFilter: validFilter(saved.favoriteFilter),
    mode: saved.mode === "both" ? "both" : "work",
    orientation: saved.orientation === "horizontal" ? "horizontal" : "vertical",
  };
}

export function saveState(storage, state) {
  try { storage.setItem(storageKey, JSON.stringify(state)); } catch { /* Reading still works. */ }
}

export function matches(poem, filter) {
  return filter === "all" || (filter === "haiku" ? poem.kind === "俳句" : poem.kind !== "俳句");
}

export function emptyReader() {
  return { history: [], index: -1, seen: [], detail: false };
}

export function draw(reader, pool, random = Math.random) {
  if (!pool.length) return false;
  const previous = reader.history[reader.index]?.id;
  const seen = new Set(reader.seen);
  let remaining = pool.filter((id) => !seen.has(id));
  if (!remaining.length) {
    reader.seen = [];
    remaining = pool.length === 1 ? pool : pool.filter((id) => id !== previous);
  }
  const id = remaining[Math.floor(random() * remaining.length)];
  reader.seen.push(id);
  if (id !== previous) {
    reader.history.push({ id, detailed: false });
    reader.index = reader.history.length - 1;
  }
  reader.detail = false;
  return true;
}

export function next(reader, pool, mode) {
  const current = reader.history[reader.index];
  if (mode === "both" && current && !reader.detail) {
    reader.detail = true;
    current.detailed = true;
  } else if (reader.index < reader.history.length - 1) {
    reader.index += 1;
    reader.detail = false;
  } else {
    draw(reader, pool);
  }
}

export function canGoBack(reader, mode) {
  return reader.index > 0 || (mode === "both" && reader.detail);
}

export function previous(reader, mode) {
  if (!canGoBack(reader, mode)) return;
  if (mode === "both" && reader.detail) {
    reader.detail = false;
    return;
  }
  reader.index -= 1;
  reader.detail = mode === "both" && reader.history[reader.index].detailed;
}
