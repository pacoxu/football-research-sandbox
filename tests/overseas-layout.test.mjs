import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { getOverseasAppearanceEvidence } from "../assets/overseas-registration.js";
import { loadDataset } from "../scripts/lib/data-loader.mjs";

const referenceDate = "2026-12-13";
const item = {
  id: "profile", name: "Player", country: "Japan",
  sourceType: "history", club: "Club", overseasTeamLevel: "first-team"
};
function overview(record = {}) {
  return {
    europe_top_leagues_japan_korea: {
      players: [{ id: "roster", name: { en: "Player" }, country: "Japan", club: "Club", league: "League" }]
    },
    big_five_cjk_squad_roles: {
      season: "2026-2027", checked_at: "2026-10-14",
      sources: [{ id: "source", url: "https://example.org/stats" }],
      players: [{
        id: "roster", as_of: "2026-10-10", source_id: "source",
        minutes_basis: "league-table", league_minutes: 0, ...record
      }]
    }
  };
}

test("appearance counts preserve zero, unknown and actual zero-minute appearances", () => {
  const evidence = (record) => getOverseasAppearanceEvidence(item, overview(record), referenceDate)[0];
  assert.equal(evidence({ league_appearances: 0 }).appearances, 0);
  assert.equal(evidence({ league_appearances: null }).appearances, null);
  assert.equal(evidence({}).appearances, null);
  assert.equal(evidence({ league_appearances: 1 }).appearances, 1);
  assert.equal(evidence({ league_appearances: 1 }).minutes, 0);
  assert.equal(evidence({}).asOf, "2026-10-10");
  assert.equal(evidence({}).checkedAt, "2026-10-14");
});

test("never infer apps from club matches, unverified zero or incompatible evidence", () => {
  for (const record of [
    { minutes_basis: "inferred-zero", matches_available: 6 },
    { minutes_basis: "missing", league_minutes: null },
    { source_id: "absent" },
    { as_of: "2027-01-01" }
  ]) {
    assert.deepEqual(getOverseasAppearanceEvidence(item, overview(record), referenceDate), []);
  }
  for (const change of [{ country: "Korea Republic" }, { club: "Former club" }, { overseasTeamLevel: "u19-youth" }]) {
    assert.deepEqual(getOverseasAppearanceEvidence({ ...item, ...change }, overview(), referenceDate), []);
  }
  assert.deepEqual(getOverseasAppearanceEvidence(item, overview(), "2027-08-01"), []);
});

test("only scoped, sourced current-season club statistics are shown; never sum single matches", () => {
  const match = {
    season: "2026-2027", team: "Club B", competition_level: "National 2",
    statistics_scope: "club-match", appearances: 1, minutes: null,
    stats_as_of: "2026-09-19", source_checked_at: "2026-10-03",
    statistics_sources: ["https://example.org/match"]
  };
  const entries = [
    match, { ...match, stats_as_of: "2026-09-26" },
    { ...match, season: "2025-2026", appearances: 29 },
    { ...match, statistics_scope: undefined, team: "Japan U23", appearances: 6 },
    { ...match, statistics_sources: [] },
    { ...match, stats_as_of: "2027-01-01" },
    { ...match, source_checked_at: "2027-01-01" }
  ];
  const records = getOverseasAppearanceEvidence({ ...item, tournament_participation: entries }, {}, referenceDate);
  assert.equal(records.length, 2);
  assert.ok(records.every((record) => record.scope === "single-match" && record.appearances === 1));
  assert.equal(records[0].team, "Club B");
  assert.equal(records[0].minutes, null);
});

test("real China match evidence stays partial and independent of first-team inferred zero", async () => {
  const data = await loadDataset();
  const payload = { europe_top_leagues_japan_korea: data.europeTopLeaguesJapanKorea, big_five_cjk_squad_roles: data.bigFiveCjkSquadRoles };
  for (const id of ["cn-wei-xiangxin-2008", "cn-lyu-mengyang-2009"]) {
    const player = data.players.find((entry) => entry.id === id);
    const records = getOverseasAppearanceEvidence({ ...player, sourceType: "player", overseasTeamLevel: "first-team" }, payload, referenceDate);
    assert.equal(records.length, 1, id);
    assert.equal(records[0].scope, "single-match", id);
    assert.equal(records[0].appearances, 1, id);
    assert.equal(records[0].minutes, null, id);
    assert.ok(records[0].sources.length, id);
  }
  const minamino = data.europeTopLeaguesJapanKorea.players.find((player) => player.id === "jp-takumi-minamino-monaco-2026");
  const records = getOverseasAppearanceEvidence({ ...item, name: minamino.name.en, club: "Monaco" }, payload, referenceDate);
  assert.equal(records[0].appearances, 1);
  assert.equal(records[0].minutes, 0);
});

test("overseas layout keeps adjacent history, compact year selection and working topic destinations", async () => {
  const files = ["overseas.html", "big-five.html", "players.html", "stories.html", "coaches.html"];
  const [overseas, bigFive, players, stories, coaches] = await Promise.all(
    files.map((file) => readFile(new URL(`../${file}`, import.meta.url), "utf8"))
  );
  const current = overseas.indexOf('id="overseasCurrentSection"');
  const history = overseas.indexOf('id="overseasHistorySection"');
  const notes = overseas.indexOf('id="overseasCountryNotesSection"');
  assert.ok(current < history && history < notes);
  assert.match(overseas, /id="overseasYearFilter"/);
  assert.doesNotMatch(overseas, /id="overseasHeroYearFilter"|data-year=/);
  assert.doesNotMatch(overseas, /id="europeTopLeaguesRosters"|id="chinaNaturalizedPlayersCards"|id="chineseHeritagePlayersGroups"|id="bigFiveAsianCoachesCards"/);
  for (const [page, anchor, marker] of [
    ["big-five.html", "europeTopLeaguesSection", "europeTopLeaguesRosters"],
    ["players.html", "chinaNaturalizedPlayersSection", "chinaNaturalizedPlayersCards"],
    ["stories.html", "chineseHeritagePlayersSection", "chineseHeritagePlayersGroups"],
    ["coaches.html", "bigFiveAsianCoachesSection", "bigFiveAsianCoachesCards"]
  ]) {
    assert.ok(overseas.includes(`href="./${page}#${anchor}"`));
    const destination = { "big-five.html": bigFive, "players.html": players, "stories.html": stories, "coaches.html": coaches }[page];
    assert.ok(destination.includes(`id="${anchor}"`));
    assert.ok(destination.includes(`id="${marker}"`));
  }
});
