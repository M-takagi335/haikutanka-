import { filters, loadState, saveState, matches, emptyReader, draw, next, previous, canGoBack } from "./reader.js";

const icons = {
  home: '<path d="m3 11 9-8 9 8M5 10v10h14V10M10 20v-6h4v6"/>',
  bookmark: '<path d="M6 4h12v16l-6-4-6 4z"/>',
  settings: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="var(--paper)"/><circle cx="15" cy="12" r="2" fill="var(--paper)"/><circle cx="10" cy="18" r="2" fill="var(--paper)"/>',
  left: '<path d="m13 5-7 7 7 7m-7-7h14"/>',
  right: '<path d="m11 5 7 7-7 7m7-7H4"/>',
};
const icon = (name) => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + icons[name] + '</svg>';
const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);
const app = document.querySelector("#app");
const navigation = document.querySelector("#navigation");
for (const node of navigation.querySelectorAll("[data-icon]")) node.innerHTML = icon(node.dataset.icon);

let poems;
let allPools;
let state;
let dataError;
let storage;
let displayedId;
try { storage = window.localStorage; } catch { /* Storage may be unavailable. */ }

function bookmark(id) {
  const saved = Object.hasOwn(state.favorites, id);
  return `<button class="button bookmark" data-action="bookmark" data-id="${escape(id)}" aria-label="${saved ? "お気に入りを解除" : "お気に入りに登録"}" aria-pressed="${saved}">${icon("bookmark")}</button>`;
}

function filterButtons(selected) {
  return '<div class="filters" role="group" aria-label="作品種別">' +
    Object.entries(filters).map(([value, label]) =>
      `<button data-action="filter" data-value="${value}" aria-pressed="${selected === value}">${label}</button>`).join("") +
    "</div>";
}

function favoritePoems() {
  return Object.entries(state.favorites)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => poems.get(id))
    .filter((poem) => poem && matches(poem, state.favoriteFilter));
}

function context() {
  const route = location.hash.slice(1);
  const individual = route.startsWith("poem/") ? poems.get(route.slice(5)) : null;
  const favorites = route === "reading";
  const page = ["favorites", "settings"].includes(route) ? route : "reader";
  const filter = favorites ? state.favoriteFilter : state.filter;
  const key = `${favorites ? "favorites" : "all"}:${filter}`;
  return { page, favorites, filter, key, individual };
}

function reading(info) {
  const { individual, favorites, key, filter } = info;
  const pool = individual ? [individual.id] : favorites ? favoritePoems().map(({ id }) => id)
    : allPools[filter];
  if (individual && displayedId !== individual.id) {
    individualReader = emptyReader();
    displayedId = individual.id;
  }
  const reader = individual ? individualReader : (state.readers[key] ??= emptyReader());
  if (!reader.history.length) draw(reader, pool);
  return { reader, pool, poem: poems.get(reader.history[reader.index]?.id) };
}

let individualReader = emptyReader();

function details(poem) {
  const rows = [
    ["作品種別", poem.kind], ["読み仮名", poem.reading], ["作者", poem.author], ["万葉仮名", poem.original],
    ["歌集・句集", poem.collection], ["作品番号", poem.number], ["巻・部立", poem.division],
    ["詞書", poem.preface], ["季節", poem.season], ["季語", poem.kigo],
    ["現代語訳", poem.translation], ["解説・注釈", poem.notes],
  ].filter(([, value]) => value);
  const terms = [poem.text.replace(/\n/g, " "), poem.author].filter(Boolean).join(" ");
  const source = new URL(poem.source);
  return `<section class="detail" id="detail" aria-labelledby="detail-title">
    <h2 id="detail-title">作品の詳細</h2>
    <dl>${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join("")}</dl>
    <div class="actions">
      <a class="button" href="${escape(source.href)}" target="_blank" rel="noopener noreferrer">出典を見る ↗</a>
      <a class="button" href="https://www.google.com/search?q=${escape(encodeURIComponent(terms))}" target="_blank" rel="noopener noreferrer">作品を検索 ↗</a>
    </div>
  </section>`;
}

function readerView(info) {
  const { reader, pool, poem } = reading(info);
  const scope = info.favorites ? "お気に入り鑑賞" : info.individual ? "お気に入りの作品" : "";
  const scopeActions = scope ? `<div class="toolbar"><p class="collection">${scope}</p>
    <a class="button" href="#${info.favorites ? "home" : "favorites"}">${info.favorites ? "全作品に戻る" : "一覧に戻る"}</a></div>` : "";
  const toolbar = `<div class="toolbar">${info.individual ? "" : filterButtons(info.filter)}
    <button class="button" data-action="mode" aria-pressed="${state.mode === "both"}">鑑賞モード・${state.mode === "both" ? "作品＋詳細" : "作品のみ"}</button></div>`;
  if (!poem) return scopeActions + toolbar + '<p class="message">この作品種別に該当する作品はありません。</p>';
  const nextDisabled = !info.individual && !pool.length && reader.index === reader.history.length - 1
    && (state.mode !== "both" || reader.detail);
  const controls = `<div class="reader-controls">
    <button class="button" data-action="previous" ${!canGoBack(reader, state.mode) ? "disabled" : ""}>${icon("left")}前へ</button>
    <button class="button" data-action="detail" aria-expanded="${reader.detail}">${reader.detail ? "詳細を閉じる" : "詳細"}</button>
    <button class="button primary" data-action="next" ${nextDisabled ? "disabled" : ""}>次へ${icon("right")}</button>
  </div>`;
  return scopeActions + toolbar + `<article class="reader ${state.orientation}" aria-label="鑑賞中の作品">
    <div class="reader-top"><span class="kind">${escape(poem.kind)}</span>${bookmark(poem.id)}</div>
    <div aria-live="polite" aria-atomic="true">
      <div class="poem"><p class="verse">${escape(poem.text)}</p></div>
      <p class="metadata"><strong>${escape(poem.author || "作者不明")}</strong>${escape(poem.collection)}</p>
    </div>
    ${reader.detail ? details(poem) : ""}
    ${controls}
  </article>`;
}

function favoritesView() {
  const list = favoritePoems();
  const items = list.map((poem) => `<li>
    <button class="favorite-item" data-action="open" data-id="${escape(poem.id)}">
      <span class="kind">${escape(poem.kind)}</span><strong>${escape(poem.text)}</strong>
      <small>${escape(poem.author || "作者不明")} ／ ${escape(poem.collection)}</small>
    </button>${bookmark(poem.id)}</li>`).join("");
  return `<div class="list-header"><h1>お気に入り</h1>
    <button class="button primary" data-action="random" ${list.length ? "" : "disabled"}>ランダムに読む</button>
  </div>${filterButtons(state.favoriteFilter)}${list.length ? `<ul class="favorite-list">${items}</ul>`
    : `<p class="message">${Object.keys(state.favorites).length ? "この作品種別のお気に入りはありません。" : "お気に入りはまだありません。"}</p>`}`;
}

function settingsView() {
  const field = (name, title, choices) => `<fieldset><legend>${title}</legend>${choices.map(([value, label]) =>
    `<label><input type="radio" name="${name}" value="${value}" ${state[name] === value ? "checked" : ""}>${label}</label>`).join("")}</fieldset>`;
  return `<section class="panel"><h1>設定</h1>
    ${field("orientation", "表示形式", [["vertical", "縦書き"], ["horizontal", "横書き"]])}
    ${field("mode", "鑑賞モード", [["work", "作品のみ"], ["both", "作品＋詳細"]])}
    <p class="credits"><a href="https://github.com/M-takagi335/haikutanka-#作品データと利用条件" target="_blank" rel="noopener noreferrer">作品データの出典と利用条件 ↗</a></p>
  </section>`;
}

function render({ focus, resetScroll = false, reveal = false } = {}) {
  if (!state) return;
  const info = context();
  if (!info.individual) displayedId = undefined;
  const navPage = info.page === "reader" ? (info.favorites || info.individual ? "favorites" : "home") : info.page;
  for (const link of navigation.querySelectorAll("a")) {
    if (link.dataset.page === navPage) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  app.innerHTML = info.page === "settings" ? settingsView()
    : dataError ? '<p class="message" role="alert">作品データを読み込めませんでした。</p><button class="button" data-action="retry">再読み込み</button>'
      : info.page === "favorites" ? favoritesView() : readerView(info);
  app.setAttribute("aria-busy", "false");
  if (!dataError) saveState(storage, state);
  if (resetScroll) window.scrollTo(0, 0);
  if (focus) {
    const buttons = [...app.querySelectorAll("button[data-action]")];
    const equivalent = buttons.find((button) =>
      !button.disabled && ["action", "value", "id"].every((key) => button.dataset[key] === focus[key]));
    (equivalent ?? buttons.find((button) => !button.disabled && button.dataset.action === "next")
      ?? buttons.find((button) => !button.disabled))?.focus({ preventScroll: true });
  }
  if (reveal) document.querySelector(".detail")?.scrollIntoView({ block: "nearest" });
}

app.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button || button.disabled) return;
  const { action, id, value } = button.dataset;
  if (action === "retry") { initialize(); return; }
  const info = context();
  let reveal = false;
  if (action === "filter") {
    state[info.favorites || info.page === "favorites" ? "favoriteFilter" : "filter"] = value;
  } else if (action === "mode") {
    state.mode = state.mode === "both" ? "work" : "both";
  } else if (action === "bookmark") {
    if (Object.hasOwn(state.favorites, id)) delete state.favorites[id];
    else state.favorites[id] = Date.now();
  } else if (action === "open" || action === "random") {
    if (action === "random") {
      const reader = state.readers[`favorites:${state.favoriteFilter}`];
      if (reader && !Object.hasOwn(state.favorites, reader.history[reader.index]?.id)) {
        reader.index = reader.history.length - 1;
        draw(reader, favoritePoems().map(({ id }) => id));
      }
    }
    location.hash = action === "open" ? `poem/${id}` : "reading";
    return;
  } else {
    const { reader, pool } = reading(info);
    if (action === "next") next(reader, pool, state.mode);
    if (action === "previous") previous(reader, state.mode);
    if (action === "detail") {
      reader.detail = !reader.detail;
      if (reader.detail) reader.history[reader.index].detailed = true;
    }
    reveal = reader.detail;
  }
  render({ focus: button.dataset, resetScroll: action === "next" && !reveal, reveal });
});

app.addEventListener("change", ({ target }) => {
  if (target.matches('input[type="radio"]')) {
    state[target.name] = target.value;
    if (!dataError) saveState(storage, state);
  }
});
window.addEventListener("hashchange", () => render({ resetScroll: true }));

async function initialize() {
  app.setAttribute("aria-busy", "true");
  app.innerHTML = '<p class="message" role="status">作品を読み込んでいます…</p>';
  try {
    const response = await fetch("./poems.json");
    if (!response.ok) throw new Error("Data unavailable");
    const records = await response.json();
    poems = new Map(records.filter((poem) => poem?.id && poem.text && poem.collection && poem.kind &&
      /^https:\/\/ja\.wikisource\.org\//.test(poem.source)).map((poem) => [poem.id, poem]));
    if (!poems.size) throw new Error("No valid records");
    allPools = Object.fromEntries(Object.keys(filters).map((filter) => [
      filter, Array.from(poems.values()).filter((poem) => matches(poem, filter)).map(({ id }) => id),
    ]));
    dataError = false;
  } catch {
    poems = new Map();
    dataError = true;
  }
  state = loadState(storage, poems);
  render();
}

initialize();
