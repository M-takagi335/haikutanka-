import { readFile, writeFile } from "node:fs/promises";
import { linkedVolumes, page } from "./wiki.mjs";
import { basho, duplicateKey, kinkai, manyo, numbered, schoolSelection, tanka, travelHaiku } from "./extract.mjs";

const books = [
  { id: "manyo", name: "万葉集", kind: "和歌", extract: manyo, volumes: /\/第[一二三四五六七八九十]+巻$/ },
  { id: "kokin", name: "古今和歌集", kind: "和歌", extract: numbered, volumes: /\/巻[一二三四五六七八九十]+$/ },
  { id: "gosen", name: "後撰和歌集", kind: "和歌", extract: numbered, volumes: /\/巻第[一二三四五六七八九十]+$/ },
  { id: "shui", name: "拾遺和歌集", kind: "和歌", extract: numbered, volumes: /\/巻第[一二三四五六七八九十]+$/ },
  { id: "senzai", name: "千載和歌集", kind: "和歌", extract: numbered, volumes: /\/巻第[一二三四五六七八九十]+$/ },
  { id: "shinkokin", name: "新古今和歌集", kind: "和歌", extract: numbered, volumes: /\/巻第[一二三四五六七八九十]+$/ },
  { id: "kinkai", name: "金槐和歌集", kind: "和歌", extract: kinkai, volumes: /\/卷之[上中下]$/ },
  { id: "ichiaku", name: "一握の砂", kind: "短歌", author: "石川啄木", extract: tanka },
  { id: "baranome", name: "初等科國語 六", title: "初等科國語 六/ばらの芽", kind: "短歌", extract: schoolSelection },
  { id: "basho", name: "芭蕉俳句全集", kind: "俳句", extract: basho },
  { id: "okunohosomichi", name: "おくのほそ道", kind: "俳句", extract: travelHaiku },
];

const dataUrl = new URL("../public/poems.json", import.meta.url);
const reportUrl = new URL("../public/sources.json", import.meta.url);
const previous = await readFile(dataUrl, "utf8").then(JSON.parse).catch((error) => {
  if (error.code !== "ENOENT") throw error;
  return [];
});
const records = [];
const failures = [];
const sources = [];
const ids = new Set();
const texts = new Set();
const sourceTitle = (source) => {
  const url = new URL(source);
  return (url.searchParams.get("title") || decodeURIComponent(url.pathname.slice(6))).replace(/_/g, " ");
};

for (const book of books) {
  const start = records.length;
  let titles;
  try {
    if (book.volumes) {
      titles = linkedVolumes(await page(book.name), new RegExp(`^${book.name}${book.volumes.source}`));
      if (!titles.length) throw new Error("巻へのリンクがありません");
    } else titles = [book.title || book.name];
  } catch (error) {
    failures.push({ title: book.name, reason: error.message });
    titles = [...new Set(previous.filter((poem) => poem.collection === book.name).map((poem) => sourceTitle(poem.source)))];
  }
  for (const title of titles) {
    let extracted;
    let revision;
    try {
      const source = await page(title);
      revision = source.url.href;
      extracted = book.extract(source, book);
      if (!extracted.length) throw new Error("対応する作品の形式が見つかりません");
    } catch (error) {
      extracted = previous.filter((poem) => poem.collection === book.name && sourceTitle(poem.source) === title);
      revision = extracted[0]?.source.split("#")[0];
      failures.push({ title, reason: error.message, retained: extracted.length });
    }
    let count = 0;
    for (const poem of extracted) {
      const key = duplicateKey(poem);
      if (ids.has(poem.id) || texts.has(key)) continue;
      ids.add(poem.id);
      texts.add(key);
      records.push(poem);
      count += 1;
    }
    if (revision) sources.push({ title, collection: book.name, url: revision, extracted: extracted.length, count });
  }
  console.log(`${book.name}　${records.length - start}件`);
}

for (const failure of failures) console.warn(failure);
const kinds = new Set(records.map(({ kind }) => kind));
if (kinds.size !== 3) throw new Error("3種類の作品データが揃っていないため、既存データは維持されました。");
await writeFile(dataUrl, `[\n${records.map((poem) => JSON.stringify(poem)).join(",\n")}\n]\n`);
await writeFile(reportUrl, JSON.stringify({ sources, failures }, null, 2) + "\n");
console.log(`合計　${records.length}件`);
