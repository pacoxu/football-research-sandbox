import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const archive = JSON.parse(await readFile(new URL("../data/raw/tournament-archive.json", import.meta.url), "utf8"));
const focus = JSON.parse(await readFile(new URL("../data/raw/tournaments.json", import.meta.url), "utf8"));
const byId = (id) => archive.find((tournament) => tournament.id === id);

test("records the 2027 Asian Cup draw with China in Group C and no stale fixtures", () => {
  const cup = byId("afc-asian-cup-2027");
  assert.deepEqual(cup.date_range, { start: "2027-12-23", end: "2028-01-21" });
  assert.equal(cup.date_precision, "provisional");
  assert.equal(cup.participants.teams.length, 24);
  assert.equal(cup.final_draw.groups.length, 6);
  assert.ok(cup.final_draw.groups.every(({ teams }) => teams.length === 4));
  assert.deepEqual(cup.china_group_stage.teams, ["IR Iran", "Syria", "Kyrgyz Republic", "China PR"]);
  assert.deepEqual(cup.china_group_stage.fixtures, []);
  assert.ok(focus.some(({ id }) => id === cup.id));
});

test("records the 2027 AFC U17 hosts, finalists and qualification groups", () => {
  const u17 = byId("afc-u17-2027");
  assert.equal(u17.host, "Uzbekistan");
  assert.deepEqual(u17.date_range, { start: "2027-05-13", end: "2027-05-29" });
  assert.equal(u17.participants.teams.length, 16);
  assert.ok(u17.participants.teams.some(({ team }) => team === "China PR"));
  assert.equal(u17.final_draw.status, "pending");
  const [qualifiers] = u17.qualifiers;
  assert.equal(qualifiers.groups.length, 7);
  assert.equal(qualifiers.groups.flatMap(({ teams }) => teams).length, 35);
});

test("keeps the 2027 U20 World Cup field partial until Asia qualifies", () => {
  const teams = byId("fifa-u20-world-cup-2027").participants;
  assert.equal(teams.status, "partial");
  assert.equal(teams.teams.length, 12);
  assert.equal(teams.teams.filter(({ entry_status }) => entry_status === "qualified").length, 10);
});
