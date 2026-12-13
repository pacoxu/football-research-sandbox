import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const archiveUrl = new URL("../data/raw/tournament-archive.json", import.meta.url);
const focusUrl = new URL("../data/raw/tournaments.json", import.meta.url);

async function loadTournament() {
  const archive = JSON.parse(await readFile(archiveUrl, "utf8"));
  return archive.find(({ id }) => id === "afc-u20-2027");
}

test("records the official 2027 AFC U20 final draw and China's group fixtures", async () => {
  const tournament = await loadTournament();
  const focus = JSON.parse(await readFile(focusUrl, "utf8")).find(({ id }) => id === tournament.id);

  assert.equal(tournament.status, "upcoming");
  assert.equal(focus.last_checked, "2026-12-12");
  assert.equal(tournament.participants.status, "complete");
  assert.equal(tournament.participants.teams.length, 16);
  assert.equal(tournament.final_draw.status, "complete");
  assert.deepEqual(tournament.final_draw.groups, [
    { name: "Group A", teams: ["China PR", "IR Iran", "Tajikistan", "Malaysia"] },
    { name: "Group B", teams: ["Saudi Arabia", "Uzbekistan", "Indonesia", "Lebanon"] },
    { name: "Group C", teams: ["Korea Republic", "Iraq", "Thailand", "DPR Korea"] },
    { name: "Group D", teams: ["Japan", "Jordan", "Oman", "India"] }
  ]);
  assert.deepEqual(
    tournament.china_group_stage.fixtures.map(({ date, opponent, status, kickoff_beijing, venue }) => [
      date, opponent, status, kickoff_beijing, venue
    ]),
    [
      ["2027-03-24", "Malaysia", "scheduled", "2027-03-24 19:30", "Huanglong Sports Centre Stadium"],
      ["2027-03-27", "Tajikistan", "scheduled", "2027-03-27 19:30", "Huanglong Sports Centre Stadium"],
      ["2027-03-30", "IR Iran", "scheduled", "2027-03-30 19:30", "Huanglong Sports Centre Stadium"]
    ]
  );
  assert.match(focus.headline, /分组已出炉/);
  assert.ok(tournament.source_version.some(({ type }) => type === "afc-final-draw"));
  assert.ok(tournament.source_version.some(({ type }) => type === "cfa-match-schedule"));
});
