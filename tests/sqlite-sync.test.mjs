import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { syncSqlite } from "../scripts/sync-sqlite.mjs";

test("SQLite sync preserves optional China fields as null", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "football-sqlite-test-"));
  const databasePath = await syncSqlite({ databasePath: path.join(directory, "test.sqlite") });
  const db = new DatabaseSync(databasePath, { readOnly: true });

  try {
    const rows = db
      .prepare(`
        SELECT id, china_status, china_summary
        FROM tournament_archive
        WHERE id IN ('jiangsu-city-league-2025', 'jiangsu-city-league-2026')
        ORDER BY id
      `)
      .all();

    assert.deepEqual(rows.map((row) => ({ ...row })), [
      {
        id: "jiangsu-city-league-2025",
        china_status: null,
        china_summary: null
      },
      {
        id: "jiangsu-city-league-2026",
        china_status: null,
        china_summary: null
      }
    ]);
    const watch = db.prepare(`
      SELECT name, role, score, player_id, source_url
      FROM tournament_scouting_watch
      WHERE tournament_id = 'fifa-u17-world-cup-2026'
      ORDER BY name
    `).all();
    assert.equal(watch.length, 29);
    assert.deepEqual({ ...watch.find((row) => row.name === "Zhao Songyuan") }, {
      name: "Zhao Songyuan",
      role: "ST",
      score: 88,
      player_id: "cn-zhao-songyuan-2009",
      source_url: "https://x.com/Ahadhaider8/status/2126982686925635779"
    });
    assert.equal(watch.find((row) => row.name === "F. Araya").score, null);
    const cfi = JSON.parse(db.prepare(`
      SELECT cfi_scouting_map_json FROM tournament_archive WHERE id = 'fifa-u17-world-cup-2026'
    `).get().cfi_scouting_map_json);
    assert.equal(cfi.players.length, 19);
    assert.equal(cfi.players.find(({ player_id }) => player_id === cfi.author_top_three[0]).score, 65.27);
    const knockout = db.prepare(`
      SELECT match_date, home, away, status, score, penalty_score, winner
      FROM tournament_knockout_matches
      WHERE tournament_id = 'fifa-u17-world-cup-2026'
      ORDER BY match_date, home
    `).all();
    assert.equal(knockout.length, 28);
    assert.deepEqual({ ...knockout.find((row) => row.home === "Croatia") }, {
      match_date: "2026-11-30",
      home: "Croatia",
      away: "Uruguay",
      status: "completed",
      score: "2-2",
      penalty_score: "6-5",
      winner: "Croatia"
    });
    assert.deepEqual({ ...knockout.find((row) => row.home === "China PR") }, {
      match_date: "2026-12-01",
      home: "China PR",
      away: "Serbia",
      status: "played",
      score: "2-4",
      penalty_score: null,
      winner: "Serbia"
    });
    assert.deepEqual({ ...knockout.find((row) => row.match_date === "2026-12-03" && row.home === "Italy") }, {
      match_date: "2026-12-03", home: "Italy", away: "Belgium", status: "played",
      score: "2-0", penalty_score: null, winner: "Italy"
    });
    assert.equal(knockout.find((row) => row.match_date === "2026-12-07" && row.home === "Spain").away, "Argentina");
    assert.deepEqual({ ...knockout.find((row) => row.match_date === "2026-12-04" && row.home === "Japan") }, {
      match_date: "2026-12-04", home: "Japan", away: "Colombia", status: "played",
      score: "2-1", penalty_score: null, winner: "Japan"
    });
  } finally {
    db.close();
    await rm(directory, { recursive: true, force: true });
  }
});
