import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { draw, emptyReader, loadState, next, previous, saveState } from "../public/reader.js";
import { duplicateKey } from "../scripts/extract.mjs";

test("一巡の間は重複せず、境界で直前の作品を避ける", () => {
  const reader = emptyReader();
  const pool = ["a", "b", "c"];
  for (let count = 0; count < 7; count += 1) draw(reader, pool, () => 0);
  assert.deepEqual(reader.history.map(({ id }) => id), ["a", "b", "c", "a", "b", "c", "a"]);
  draw(reader, [], () => 0);
  assert.equal(reader.history.length, 7);
});

test("作品と詳細を交互に開き、前後移動で抽出済み作品を再利用する", () => {
  const reader = emptyReader();
  const pool = ["a", "b"];
  draw(reader, pool, () => 0);
  next(reader, pool, "both");
  assert.equal(reader.detail, true);
  assert.equal(reader.index, 0);
  next(reader, pool, "both");
  assert.equal(reader.index, 1);
  previous(reader, "both");
  assert.equal(reader.detail, true);
  assert.equal(reader.index, 0);
  previous(reader, "both");
  assert.equal(reader.detail, false);
  next(reader, pool, "both");
  next(reader, pool, "both");
  assert.equal(reader.history.length, 2);
  assert.equal(reader.index, 1);
});

test("お気に入りを解除した作品は次の抽出に含まれない", () => {
  const reader = emptyReader();
  draw(reader, ["a", "b"], () => 0);
  draw(reader, ["b"], () => 0);
  draw(reader, ["b"], () => 0);
  assert.deepEqual(reader.history.map(({ id }) => id), ["a", "b"]);
});

test("保存済みの設定・お気に入り・履歴を復元し、不整合を処理する", () => {
  let contents;
  const storage = { getItem: () => contents, setItem: (_, value) => { contents = value; } };
  const poems = new Map([["a", {}], ["b", {}]]);
  const state = loadState(storage, poems);
  state.orientation = "horizontal";
  state.favorites.a = 100;
  state.favorites.removed = 200;
  state.readers["all:all"] = emptyReader();
  draw(state.readers["all:all"], ["a", "b"], () => 0);
  saveState(storage, state);
  assert.deepEqual(loadState(storage, poems), state);
  assert.deepEqual(loadState(storage, new Map()).favorites, state.favorites);
  contents = "{broken";
  assert.equal(loadState(storage, poems).orientation, "vertical");
});

test("収録データの種別、ID、原文、出典と件数が一致する", () => {
  const poems = JSON.parse(readFileSync(new URL("../public/poems.json", import.meta.url)));
  const { sources } = JSON.parse(readFileSync(new URL("../public/sources.json", import.meta.url)));
  assert.deepEqual(new Set(poems.map(({ kind }) => kind)), new Set(["和歌", "短歌", "俳句"]));
  assert.equal(new Set(poems.map(({ id }) => id)).size, poems.length);
  assert.equal(new Set(poems.map(duplicateKey)).size, poems.length);
  assert.equal(sources.reduce((sum, source) => sum + source.count, 0), poems.length);
  for (const poem of poems) {
    assert.ok(poem.id && poem.text && poem.collection);
    const source = new URL(poem.source);
    assert.equal(source.origin, "https://ja.wikisource.org");
    assert.ok(source.searchParams.has("oldid"));
  }
});
