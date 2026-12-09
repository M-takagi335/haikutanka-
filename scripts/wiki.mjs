import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { setTimeout } from "node:timers/promises";
import { load } from "cheerio";

export const origin = "https://ja.wikisource.org";
const cache = resolve(process.env.WAKAMEKURI_CACHE || ".wiki-cache");
const offline = process.argv.includes("--offline");
const refresh = process.argv.includes("--refresh");
const userAgent = "Wakamekuri/1.0 (https://github.com/M-takagi335/haikutanka-/issues)";
export const wikiUrl = (title) => new URL("/wiki/" + title.split("/").map(encodeURIComponent).join("/"), origin);

export async function page(title) {
  const url = wikiUrl(title);
  const filename = resolve(cache, createHash("sha256").update(title).digest("hex") + ".html");
  let html = refresh ? null : await readFile(filename, "utf8").catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return null;
  });
  if (!html) {
    if (offline) throw new Error("キャッシュにありません");
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await setTimeout(attempt ? attempt * 1500 : 220);
      const response = await fetch(url, { headers: { "User-Agent": userAgent }, signal: AbortSignal.timeout(15000) });
      if (response.ok) {
        html = await response.text();
        break;
      }
      if (response.status === 429 || response.status === 503) {
        const retry = response.headers.get("retry-after");
        const seconds = Number(retry);
        const delay = retry && Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retry) - Date.now();
        if (delay > 60000) throw new Error(`HTTP ${response.status}（取得制限）`);
        await setTimeout(Math.max(1000, delay || 0));
        continue;
      }
      throw new Error(`HTTP ${response.status}`);
    }
    if (!html) throw new Error("応答なし");
    await mkdir(cache, { recursive: true });
    await writeFile(filename, html);
  }
  const $ = load(html);
  const root = $("#mw-content-text > .mw-parser-output").first();
  if (!root.length || root.find(".noarticletext").length) throw new Error("本文が見つかりません");
  const revision = $("#mw-content-text > .printfooter a").attr("href");
  const canonical = revision ? new URL(revision, origin) : url;
  root.find("style,script,.mw-editsection,.pagenum,.noprint,.reference").remove();
  return { $, root, url: canonical, title };
}

export function linkedVolumes({ $, root }, pattern) {
  return [...new Set(root.find("a[href]").map((_, element) => {
    const href = new URL($(element).attr("href"), origin);
    const title = decodeURIComponent(href.pathname.replace(/^\/wiki\//, "")).replace(/_/g, " ");
    return href.origin === origin && pattern.test(title) ? title : null;
  }).get())];
}
