import { createHash } from "node:crypto";

const compact = (value) => value.normalize("NFKC").replace(/[\s。、・！？]/gu, "");
export const duplicateKey = (poem) => compact(poem.text);
const digest = (value) => createHash("sha256").update(value).digest("hex").slice(0, 20);
const unknown = /^(?:よみ人しらず|よみ人しらす|詠み人知らず|読人不知|作者不明|不明|なし|[―—－-]+)$/u;
const clean = (value) => value.trim().replace(/[\t\r\n]+/g, "");
const field = (value = "") => unknown.test(value) ? "" : value;
const seasonOf = (label) => label.match(/^[春夏秋冬]/)?.[0] || "";

function record(page, book, text, extra = {}, anchor = "") {
  const source = new URL(page.url);
  if (anchor) source.hash = anchor;
  return {
    id: `${book.id}-${extra.number || digest(compact(text))}`,
    text, kind: book.kind, collection: book.name, source: source.href,
    ...Object.fromEntries(Object.entries(extra).filter(([, value]) => value)),
  };
}

export function numbered(page, book) {
  const { $, root } = page;
  const lines = root.find("section > p").map((_, element) => clean($(element).text())).get();
  const result = [];
  let division = page.title.split("/").at(-1);
  for (let i = 0; i < lines.length; i += 1) {
    if (/^巻[一二三四五六七八九十]+(?:：.+)?$/.test(lines[i])) division = lines[i];
    const match = lines[i].match(/^(?:<span id="\d{5}">)?(\d{5})$/);
    if (!match) continue;
    const number = match[1];
    const preface = lines[i + 1];
    if (!preface?.startsWith("[詞書]")) continue;
    const candidates = lines.slice(i + 2, i + 5);
    const readingIndex = candidates.findIndex((value) => value.split("－").length === 5);
    if (readingIndex < 1) continue;
    const reading = candidates[readingIndex];
    const text = candidates[readingIndex - 1];
    const author = readingIndex === 2 ? candidates[0] : "";
    if (!text || text.length > 70 || /^(?:\[|\d{5}$|<span)/.test(text)) continue;
    result.push(record(page, book, text, {
      number, division, author: field(author), preface: field(preface.slice(4).trim()),
      season: seasonOf(division.split("：")[1] || ""), reading,
    }, lines[i] === number ? number : ""));
  }
  return result;
}

export function manyo(page, book) {
  const { $, root } = page;
  const blocks = [];
  let block;
  for (const p of root.find("section > p").toArray()) {
    const m = clean($(p).text()).match(/^\[([^\]]+)\](.*)$/u);
    if (!m) continue;
    if (m[1] === "歌番号") {
      block = {};
      blocks.push(block);
    }
    if (block) block[m[1]] = m[2].trim();
  }
  return blocks.flatMap((item) => {
    const anchor = item.歌番号;
    const number = anchor?.match(/^\d{2}\/(\d{4})$/)?.[1];
    const text = item.訓読?.replace(/\s*<?\[[^\]]+\]>?\s*/gu, "").trim();
    const reading = item.仮名;
    if (!number || !text || !reading || reading.split(/\s+/).length !== 5 ||
      !/^[\p{Script=Hiragana}\p{Script=Katakana}ー\s]+$/u.test(reading) ||
      /(?:^|\s)長歌(?:\s|$)/u.test(item.事項 || "") || text.length > 75) return [];
    const author = field(item.事項?.match(/作者[：:]\s*([^\s/]+)/u)?.[1]);
    const category = item.事項?.match(/^(雑歌|相聞|挽歌)/u)?.[0];
    const volume = page.title.split("/").at(-1);
    return [record(page, book, text, {
      number, author, reading, original: item.原文, preface: field(item.題詞), notes: field(item.左注),
      division: category ? `${volume}・${category}` : volume,
    }, anchor)];
  });
}

function verseText($, node) {
  const clone = node.clone();
  clone.find("rt,rp,.wst-inline-note,sup,.sic").remove();
  clone.find("br").replaceWith("\n");
  return clean(clone.text().replace(/\n\s*\n/g, "\n"));
}

export function kinkai(page, book) {
  const { $, root } = page;
  const result = [];
  const volume = page.title.split("/").at(-1);
  for (const section of root.find("section").toArray()) {
    let preface = "";
    const heading = $(section).children(".mw-heading").find("h2,h3").first().text().trim();
    const division = [volume, heading].filter(Boolean).join("・");
    for (const row of $(section).children("table").find("tr").toArray()) {
      const cells = $(row).children("td");
      if (cells.length !== 3) continue;
      const number = cells.eq(0).find("span[id]").first().attr("id");
      const text = verseText($, cells.eq(1));
      if (!number && !cells.eq(0).text().trim()) preface = text;
      if (!/^\d{3}$/.test(number || "") || !text || text.length > 65) continue;
      result.push(record(page, book, text, {
        number, author: "源実朝", preface, division, season: seasonOf(heading),
      }, number));
      preface = "";
    }
  }
  return result;
}

export function tanka(page, book) {
  const { $, root } = page;
  const result = [];
  let chapter = "";
  for (const section of root.find("section").toArray()) {
    const node = $(section);
    let subdivision = "";
    let anchor;
    let group = [];
    function finish() {
      if (chapter && group.length === 3 && group.join("").length <= 75) {
        const division = [chapter, subdivision].filter(Boolean).join("・");
        result.push(record(page, book, group.join("\n"), { author: book.author, division }, anchor));
      }
      group = [];
    }
    for (const element of node.children().toArray()) {
      if (element.tagName !== "p") {
        finish();
        const heading = $(element).children("h2,h3").first();
        if (heading.length) {
          anchor = heading.attr("id");
          if (heading.is("h3")) { chapter = heading.text().trim(); subdivision = ""; }
          else subdivision = heading.text().trim();
        }
        continue;
      }
      const text = verseText($, $(element));
      if (text) group.push(text);
      else finish();
    }
    finish();
  }
  return result;
}

export function schoolSelection(page, book) {
  const { $, root } = page;
  const result = [];
  const section = root.find("section").last();
  const heading = section.find("h3").first();
  for (const paragraph of section.children("p").toArray()) {
    const link = $(paragraph).prev("div").find('a[href*="ja.wikipedia.org/wiki/"]').first();
    const author = link.attr("title")?.replace(/^w:/u, "");
    if (!author) continue;
    const lines = $(paragraph).clone();
    lines.find("rt,rp,.wst-inline-note,sup").remove();
    lines.find("br").replaceWith("\n");
    for (const line of lines.text().split(/\n+/)) {
      if (line.trim()) result.push(record(page, book, line.trim(), {
        author, division: heading.text().trim(),
      }, heading.attr("id")));
    }
  }
  return result;
}

export function travelHaiku(page, book) {
  const { $, root } = page;
  const attribution = /^(　{3})(\S.{7,30}?)　{2}(曾良|擧白|みのゝ商人)$/u;
  return root.find("section > p").toArray().flatMap((element) => {
    const verse = $(element).clone();
    verse.find("rt,rp").remove();
    const match = verse.text().trimEnd().match(attribution);
    if (!match) return [];
    const [, , text, author] = match;
    return [record(page, book, text, { author }, $(element).attr("id"))];
  });
}

export function basho(page, book) {
  const { $, root } = page;
  const result = [];
  let division = "";
  let topic = "";
  let preface = "";
  let anchor;
  for (const element of root.find(".prp-pages-output > p").toArray()) {
    const node = $(element);
    const raw = node.text();
    const text = verseText($, node);
    const chapter = node.find("[id^=chapter]").first().attr("id");
    if (chapter) { division = text; topic = ""; preface = ""; anchor = chapter; continue; }
    if (!division || !text || text === "芭蕉俳句全集終") continue;
    const indent = raw.match(/^[\t\r\n ]*(　*)/u)?.[1].length;
    if (indent === 0) { topic = text; continue; }
    if (indent === 5) { preface = text; continue; }
    if (indent !== 4) continue;
    if (text.length < 8 || text.length > 32 || /[。※\[\]［］]/u.test(text)) continue;
    result.push(record(page, book, text, {
      author: "松尾芭蕉", division: [division, topic].filter(Boolean).join("・"),
      season: division === "無季" ? "" : division, preface,
    }, anchor));
    preface = "";
  }
  return result;
}
