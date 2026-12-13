import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { loadDataset } from "../scripts/lib/data-loader.mjs";
import {
  buildBigFiveU19Appearances,
  validateBigFiveU19Appearances
} from "../scripts/lib/big-five-u19-appearances.mjs";
import { syncSqlite } from "../scripts/sync-sqlite.mjs";

function cloneInput(input) {
  return structuredClone(input);
}

test("keeps every 2007+ Big Five league appearance with resolved birth dates", async () => {
  const { bigFiveU19Appearances: input } = await loadDataset();
  const site = buildBigFiveU19Appearances(input);

  assert.equal(site.cohort.min_birth_year, 2007);
  assert.equal(site.competition_scope, "league_only");
  assert.deepEqual(input.unresolved_birth_dates, []);
  assert.ok(site.players.every((player) => player.birth_year >= 2007));
  assert.ok(site.players.every((player) => player.minutes_unresolved_matches === 0));
  assert.equal(site.summary.player_rows, site.players.length);
  assert.equal(
    site.summary.transfermarkt_birth_dates,
    site.players.filter((player) => player.birth_date_source === "transfermarkt").length
  );
  assert.ok(site.players.every((player) => !("espn_team_id" in player)));
  assert.ok(site.leagues.every((league) => !("espn_slug" in league)));

  const minutes = site.players.map((player) => player.minutes);
  assert.deepEqual(minutes, [...minutes].sort((a, b) => b - a));

  const yamal = site.players.find((player) => player.name === "Lamine Yamal");
  assert.equal(yamal.league_id, "laliga");
  assert.equal(yamal.birth_date, "2007-07-13");
});

test("rejects inconsistent Big Five U19 rows", async () => {
  const { bigFiveU19Appearances: input } = await loadDataset();
  const espnRow = input.players.findIndex((player) => player.birth_date_source === "espn");
  const tmRow = input.players.findIndex((player) => player.birth_date_source === "transfermarkt");

  const tooOld = cloneInput(input);
  tooOld.players[espnRow].birth_date = "2006-12-31";
  tooOld.players[espnRow].birth_year = 2006;
  assert.throws(() => validateBigFiveU19Appearances(tooOld), /born before 2007/);

  const badStarts = cloneInput(input);
  badStarts.players[espnRow].starts += 1;
  assert.throws(() => validateBigFiveU19Appearances(badStarts), /starts \+ sub_appearances/);

  const badCount = cloneInput(input);
  badCount.leagues[0].u19_players += 1;
  assert.throws(() => validateBigFiveU19Appearances(badCount), /u19_players/);

  const missingOverride = cloneInput(input);
  missingOverride.birth_date_overrides = missingOverride.birth_date_overrides.filter(
    (override) => override.espn_athlete_id !== input.players[tmRow].espn_athlete_id
  );
  assert.throws(() => validateBigFiveU19Appearances(missingOverride), /must match its override/);

  const unresolved = cloneInput(input);
  unresolved.unresolved_birth_dates = [{ espn_athlete_id: "1", name: "Unknown" }];
  assert.throws(() => validateBigFiveU19Appearances(unresolved), /lack a birth date/);
});

test("syncs Big Five U19 appearances into SQLite", async () => {
  const { bigFiveU19Appearances: input } = await loadDataset();
  const directory = await mkdtemp(path.join(tmpdir(), "football-u19-sqlite-"));
  const databasePath = await syncSqlite({ databasePath: path.join(directory, "test.sqlite") });
  const db = new DatabaseSync(databasePath, { readOnly: true });
  try {
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM big_five_u19_leagues").get().count, 5);
    assert.equal(
      db.prepare("SELECT COUNT(*) AS count FROM big_five_u19_appearances").get().count,
      input.players.length
    );
    const top = db
      .prepare("SELECT name, league_id FROM big_five_u19_appearances ORDER BY minutes DESC, name LIMIT 1")
      .get();
    assert.equal(top.name, input.players[0].name);
  } finally {
    db.close();
  }
});
