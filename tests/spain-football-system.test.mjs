import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadDataset } from "../scripts/lib/data-loader.mjs";
import { validateSpainDevelopmentDesign, validateSpainFootballSystem } from "../scripts/lib/spain-football-system.mjs";

const payload = JSON.parse(
  await readFile(new URL("../data/raw/spain-football-system.json", import.meta.url), "utf8")
);

test("keeps Spain senior, U19 and U16 pyramids separate", () => {
  assert.deepEqual(
    payload.pyramids.map((pyramid) => pyramid.id),
    ["senior", "u19", "u16"]
  );
  assert.equal(payload.pyramids[0].layers[0].id, "laliga");
  assert.equal(payload.pyramids[1].layers[0].id, "division-honor-juvenil");
  assert.ok(payload.summary.zh.includes("青训合同"));
});

test("does not treat Espanyol academy deals as LaLiga appearances", () => {
  const yangHonor = payload.placements.find(
    (placement) => placement.player_id === "cn-yang-alex-2005" && placement.layer_id === "division-honor-juvenil"
  );
  const lyuNacional = payload.placements.find(
    (placement) => placement.player_id === "cn-lyu-mengyang-2009" && placement.layer_id === "liga-nacional-juvenil"
  );
  assert.equal(yangHonor.contract_type, "youth-formation");
  assert.equal(lyuNacional.contract_type, "youth-formation");
  assert.equal(lyuNacional.verification_status, "mixed-source");
  assert.equal(
    payload.placements.some(
      (placement) => placement.player_id === "cn-lyu-mengyang-2009" && placement.layer_id === "laliga"
    ),
    false
  );
});

test("places Lin Liangming and Xu Tianyuan without collapsing historical tiers", () => {
  const lin = payload.placements.filter((placement) => placement.featured_record_id === "lin-liangming-spain-2015");
  const xu = payload.placements.filter((placement) => placement.featured_record_id === "xu-tianyuan-spain-2015");
  assert.deepEqual(
    lin.map((placement) => placement.layer_id).sort(),
    ["division-honor-juvenil", "segunda-division-b", "segunda-division-b", "tercera-division"].sort()
  );
  const castilla = lin.find((placement) => placement.club === "Real Madrid Castilla");
  const almeriaThird = lin.find((placement) => placement.id === "lin-liangming-segunda-b-almeria");
  const almeriaFourth = lin.find((placement) => placement.id === "lin-liangming-tercera-almeria");
  assert.equal(castilla.appearance_status, "appeared");
  assert.match(castilla.note.zh, /0 球/);
  assert.match(almeriaThird.note.zh, /4 球/);
  assert.match(almeriaFourth.note.zh, /不能写成第三级/);
  assert.equal(
    lin.some((placement) => placement.layer_id === "primera-federacion" || placement.layer_id === "laliga"),
    false
  );
  assert.deepEqual(
    xu.map((placement) => [placement.layer_id, placement.appearance_status]).sort(),
    [
      ["division-honor-juvenil", "appeared"],
      ["tercera-division", "registered-no-appearance"]
    ].sort()
  );
});

test("keeps later Chinese honour-league samples on División de Honor", () => {
  const honorNames = payload.placements
    .filter((placement) => placement.layer_id === "division-honor-juvenil")
    .map((placement) => placement.local_name)
    .sort();
  assert.deepEqual(honorNames, ["何小珂", "王皓文", "杨希", "林良铭", "徐天沅", "陈雨晟", "韩丰璘"].sort());
  for (const id of [
    "he-xiaoke-honor-juvenil",
    "han-fenglin-honor-juvenil",
    "wang-haowen-honor-juvenil",
    "chen-yusheng-honor-juvenil"
  ]) {
    const placement = payload.placements.find((item) => item.id === id);
    assert.equal(placement.verification_status, "mixed-source");
    assert.equal(placement.appearance_status, "appeared");
    assert.equal(placement.contract_type, "youth-formation");
  }
  assert.equal(
    payload.placements.some(
      (placement) => placement.featured_record_id === "he-xiaoke-spain-pathway-2021" && placement.layer_id === "primera-federacion"
    ),
    true
  );
});

test("places the 2026/27 Group 7 Chinese samples on Liga Nacional", () => {
  const wang = payload.placements.find((placement) => placement.id === "wang-xiuhao-liga-nacional");
  const huang = payload.placements.find((placement) => placement.id === "huang-zijie-liga-nacional");
  assert.equal(wang.player_id, "cn-wang-xiuhao-2009");
  assert.equal(wang.appearance_status, "appeared");
  assert.match(wang.note.zh, /2 场/);
  assert.match(wang.note.zh, /不采用/);
  assert.equal(huang.player_id, "cn-huang-zijie-2009");
  assert.equal(huang.appearance_status, "registered-no-appearance");
  assert.match(huang.note.zh, /不写已出场/);
  assert.equal(
    payload.placements.some(
      (placement) =>
        ["cn-wang-xiuhao-2009", "cn-huang-zijie-2009"].includes(placement.player_id) &&
        placement.layer_id === "division-honor-juvenil"
    ),
    false
  );
});

test("keeps the 24-name honour compilation separate from closed counts", () => {
  const census = payload.honor_census;
  assert.equal(census.players.length, 24);
  assert.deepEqual(
    census.players.map((player) => player.local_name),
    [
      "徐新", "桂宏", "徐天沅", "林良铭", "王梓翔", "闫义明", "何文超", "周潇",
      "王华鹏", "李学博", "刘凯杰", "孔荫权", "王世龙", "李天昊", "张威明", "黎腾龙",
      "王佳豪", "何小珂", "杨希", "鲁耀辉", "韩丰璘", "陈欧翔", "王皓文", "陈雨晟"
    ]
  );
  assert.equal(census.outside_sheet[0].local_name, "张奥凯");
  assert.equal(payload.u19_table.rows.find((row) => row.local_name === "林良铭").appearances, "4–17");
  assert.equal(census.players.find((player) => player.local_name === "徐天沅").compiler_appearances, "17");
  assert.equal(payload.u19_table.rows.find((row) => row.local_name === "徐天沅").appearances, "1 起");
  const atLeast15 = census.players.filter((player) => {
    const count = Number(String(player.compiler_appearances).replace("≥", ""));
    return count >= 15;
  }).map((player) => player.local_name);
  assert.deepEqual(atLeast15, ["徐新", "徐天沅", "林良铭", "何小珂", "杨希", "鲁耀辉", "陈雨晟"]);
});

test("combines honour league and Liga Nacional into one open-count table", () => {
  const rows = payload.u19_table.rows;
  assert.deepEqual(
    [...new Set(rows.map((row) => row.layer_id))].sort(),
    ["division-honor-juvenil", "liga-nacional-juvenil"]
  );
  assert.match(payload.u19_table.note.zh, /范围或「起」/);
  const lin = rows.find((row) => row.local_name === "林良铭");
  const xu = rows.find((row) => row.local_name === "徐天沅");
  const lyu = rows.find((row) => row.local_name === "吕孟洋");
  const wang = rows.find((row) => row.local_name === "汪修昊");
  const huang = rows.find((row) => row.local_name === "黄子杰");
  assert.equal(lin.appearances, "4–17");
  assert.equal(lin.goals.zh, "4–5");
  assert.equal(xu.appearances, "1 起");
  assert.equal(lyu.layer_id, "liga-nacional-juvenil");
  assert.equal(lyu.appearances, "5 起");
  assert.equal(lyu.goals.zh, "1 起");
  assert.equal(wang.appearances, "2 起");
  assert.equal(huang.appearances, "未见");
  for (const name of ["何小珂", "韩丰璘", "王皓文", "陈雨晟", "杨希"]) {
    assert.ok(rows.some((row) => row.local_name === name), `Missing U19 row for ${name}`);
  }
  assert.equal(
    rows.some((row) => row.layer_id === "laliga" || row.layer_id === "primera-federacion"),
    false
  );
});

test("keeps Wu Lei professional first-team path on LaLiga and Segunda", () => {
  const layers = payload.placements
    .filter((placement) => placement.featured_record_id === "wu-lei-espanyol-2019")
    .map((placement) => placement.layer_id)
    .sort();
  assert.deepEqual(layers, ["laliga", "segunda"]);
  assert.ok(payload.placements.every((placement) => placement.featured_record_id !== "wu-lei-espanyol-2019" || placement.contract_type === "professional"));
});

test("validates Spain placements against player and overseas records", async () => {
  const dataset = await loadDataset();
  const playerIds = new Set(dataset.players.map((player) => player.id));
  const featuredRecordIds = new Set(
    dataset.overseasHistory.countries.flatMap((country) =>
      (country.featured_records ?? []).map((record) => record.id)
    )
  );
  validateSpainFootballSystem(dataset.spainFootballSystem, playerIds, featuredRecordIds);
});

test("requires resolvable citations for principles and both comparison views", () => {
  for (const field of ["source_ids", "format_source_ids", "pathway_source_ids"]) {
    const block = structuredClone(payload.development_design);
    const row = field === "source_ids" ? block.principles[0] : block.comparisons[0];
    row[field] = ["missing-source"];
    assert.throws(() => validateSpainDevelopmentDesign(block), /Unknown Spain design source missing-source/);
    row[field] = [];
    assert.throws(() => validateSpainDevelopmentDesign(block), /Missing Spain design references/);
  }
});

test("requires bilingual rules, analysis, comparisons and source limitations", () => {
  for (const [collection, field] of [
    ["principles", "rule"],
    ["principles", "benefit"],
    ["principles", "risk"],
    ["comparisons", "formats"],
    ["comparisons", "tradeoff"],
    ["sources", "note"]
  ]) {
    const block = structuredClone(payload.development_design);
    delete block[collection][0][field].en;
    assert.throws(() => validateSpainDevelopmentDesign(block), /Missing English text/, `${collection}.${field}`);
  }
});

test("rejects ambiguous source and country identities and invalid evidence metadata", () => {
  const duplicateSource = structuredClone(payload.development_design);
  duplicateSource.sources.push(duplicateSource.sources[0]);
  assert.throws(() => validateSpainDevelopmentDesign(duplicateSource), /Duplicate Spain design source/);

  const duplicateCountry = structuredClone(payload.development_design);
  duplicateCountry.comparisons[1].id = duplicateCountry.comparisons[0].id;
  assert.throws(() => validateSpainDevelopmentDesign(duplicateCountry), /Duplicate Spain comparison country/);

  const invalidSource = structuredClone(payload.development_design);
  invalidSource.sources[0].url = "javascript:alert(1)";
  assert.throws(() => validateSpainDevelopmentDesign(invalidSource), /Invalid Spain design source URL/);
  invalidSource.sources[0].url = payload.development_design.sources[0].url;
  invalidSource.sources[0].checked_at = "unknown";
  assert.throws(() => validateSpainDevelopmentDesign(invalidSource), /Invalid Spain design source date/);
});

test("requires a sourced bilingual explanation of Japan's school and professional boundaries", () => {
  const block = structuredClone(payload.development_design);
  block.japan_pathway.source_ids = ["missing-japan-source"];
  assert.throws(() => validateSpainDevelopmentDesign(block), /Unknown Spain design source missing-japan-source/);

  block.japan_pathway.source_ids = payload.development_design.japan_pathway.source_ids;
  delete block.japan_pathway.bridges.en;
  assert.throws(() => validateSpainDevelopmentDesign(block), /Missing English text on japan_pathway.bridges/);

  delete block.japan_pathway;
  assert.throws(() => validateSpainDevelopmentDesign(block), /Missing Japan school pathway explanation/);
});

test("records the Spain-registered China U17 players against the World Cup camp list", async () => {
  const { validateSpainWorldCupSelection } = await import("../scripts/lib/spain-football-system.mjs");
  const payload = JSON.parse(await readFile(new URL("../data/raw/spain-football-system.json", import.meta.url), "utf8"));
  const block = payload.u17_world_cup_2026;
  const ids = block.rows.map((row) => row.player_id);

  for (const id of ["cn-xie-jin-2009", "cn-wang-xiuhao-2009", "cn-zhu-yuxuan-2009", "cn-lyu-mengyang-2009"]) {
    assert.ok(ids.includes(id), id);
  }
  assert.ok(block.rows.every((row) => row.world_cup_camp === false));
  assert.ok(
    payload.placements.some((placement) => placement.player_id === "cn-zhu-yuxuan-2009" && placement.club === "Getafe CF")
  );
  assert.throws(
    () => validateSpainWorldCupSelection(block, new Set(ids.slice(1))),
    /Unknown player on Spain U17 World Cup row cn-xie-jin-2009/
  );
});
