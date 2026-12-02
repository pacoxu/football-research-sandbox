import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";

import { syncSqlite } from "../scripts/sync-sqlite.mjs";

test("SQLite sync preserves optional China fields as null", async () => {
  const databasePath = await syncSqlite();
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
    const knockout = db.prepare(`
      SELECT match_date, home, away, status, score, penalty_score, winner
      FROM tournament_knockout_matches
      WHERE tournament_id = 'fifa-u17-world-cup-2026'
      ORDER BY match_date, home
    `).all();
    assert.equal(knockout.length, 24);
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
  } finally {
    db.close();
  }
});
