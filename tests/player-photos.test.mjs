import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";
import { loadDataset } from "../scripts/lib/data-loader.mjs";

const FREE_LICENSE = /^(CC BY(-SA)? \d\.\d( [a-z]{2})?|CC0|Public domain)$/i;

async function readFlagCodes() {
  const source = await readFile(new URL("../assets/app.js", import.meta.url), "utf8");
  const literal = source.match(/const COUNTRY_FLAG_CODES = (\{[\s\S]*?\n\});/)?.[1];
  assert.ok(literal, "COUNTRY_FLAG_CODES literal should exist");
  return Function(`return (${literal});`)();
}

test("player photo registry only publishes attributed, freely licensed local thumbnails", async () => {
  const { playerPhotos } = await loadDataset();
  assert.ok(playerPhotos.photos.length > 0);
  const keys = new Set();
  for (const photo of playerPhotos.photos) {
    assert.match(photo.license, FREE_LICENSE, `${photo.wikidata} licence`);
    assert.ok(photo.author && photo.subject, `${photo.wikidata} attribution`);
    assert.match(photo.commons_url, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    assert.match(photo.src, /^assets\/photos\/Q\d+\.(jpg|png|webp)$/);
    await access(new URL(`../${photo.src}`, import.meta.url));
    for (const key of photo.entity_keys) {
      assert.ok(!keys.has(key), `${key} maps to one photo only`);
      keys.add(key);
    }
  }
  assert.ok(keys.has("player:cn-zhang-yuning-1997"));
});

test("country flags cover China, Japan and Korea and every mapped code has a vendored SVG", async () => {
  const codes = await readFlagCodes();
  assert.equal(codes.China, "cn");
  assert.equal(codes.Japan, "jp");
  assert.equal(codes["Korea Republic"], "kr");
  assert.equal(codes["Chinese Taipei"], undefined);
  for (const code of new Set(Object.values(codes))) {
    await access(new URL(`../assets/flags/${code}.svg`, import.meta.url));
  }
  await access(new URL("../assets/flags/LICENSE", import.meta.url));
});
