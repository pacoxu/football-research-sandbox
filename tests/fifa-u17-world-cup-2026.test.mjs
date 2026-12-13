import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { validateTeamRosters } from "../scripts/validate-data.mjs";
import { loadDataset } from "../scripts/lib/data-loader.mjs";

const archiveUrl = new URL("../data/raw/tournament-archive.json", import.meta.url);
const focusUrl = new URL("../data/raw/tournaments.json", import.meta.url);

async function loadTournament() {
  const archive = JSON.parse(await readFile(archiveUrl, "utf8"));
  return archive.find(({ id }) => id === "fifa-u17-world-cup-2026");
}

test("keeps the report's player leads separate from official rosters and links existing profiles", async () => {
  const tournament = await loadTournament();
  const watch = tournament.scouting_watch;
  const dataset = await loadDataset();
  const players = new Map(dataset.players.map((player) => [player.id, player]));
  const entries = new Map(watch.players.map((entry) => [entry.name, entry]));

  assert.equal(watch.players.length, 29);
  assert.equal(entries.size, watch.players.length);
  assert.equal(watch.source_url, "https://x.com/Ahadhaider8/status/2126982686925635779");
  assert.deepEqual([entries.get("K. Souvlatzis").role, entries.get("K. Souvlatzis").score], ["ST", 81]);
  assert.equal(entries.get("J. Fori").country, "Colombia");
  assert.equal(entries.get("F. Araya").score, null);
  assert.ok(watch.players.filter((entry) => entry.player_id).every((entry) => players.get(entry.player_id)?.country === entry.country));
  assert.equal(entries.get("Zhao Songyuan").player_id, "cn-zhao-songyuan-2009");
  assert.equal(entries.get("A. Erkinov").player_id, "uz-amirkhon-erkinov-2009");
});

test("keeps the CFI author's picks distinct from positional scores and preserves unreported minutes", async () => {
  const { cfi_scouting_map: report } = await loadTournament();
  const { players } = await loadDataset();
  assert.equal(report.source_url, "https://x.com/CapitanAndresGR/status/2129202172017402321");
  assert.equal(new Set(report.players.map(({ name }) => name)).size, 19);
  const picks = report.author_top_three.map((id) => {
    assert.ok(players.some((player) => player.id === id && player.country === "China PR"));
    return report.players.find((entry) => entry.player_id === id);
  });
  assert.deepEqual(picks.map(({ name, role, score }) => [name, role, score]), [
    ["Z. Songyuan", "DC", 65.27], ["X. Wan", "MCO", 63.78], ["Z. Kuang", "VOI", 65.68]
  ]);
  const groups = Object.groupBy(report.players, ({ role }) => role);
  assert.equal(Object.keys(groups).length, 13);
  for (const group of Object.values(groups)) {
    assert.deepEqual(group, group.toSorted((a, b) => b.score - a.score));
  }
  assert.deepEqual(report.players.filter((entry) => "minutes" in entry).map(({ name, minutes }) => [name, minutes]), [
    ["Z. Songyuan", 337], ["G. Jin", 55]
  ]);
});

test("records China's completed Group H campaign and Round-of-32 qualification", async () => {
  const tournament = await loadTournament();

  assert.ok(tournament);
  assert.equal(tournament.status, "in-progress");
  assert.equal(tournament.china_status, "round-of-32");
  assert.equal(tournament.final_draw.status, "complete");
  assert.equal(tournament.final_draw.groups.length, 12);
  assert.deepEqual(tournament.china_group_stage.teams, ["Spain", "China PR", "Fiji", "Morocco"]);
  assert.deepEqual(
    tournament.final_draw.groups.find((group) => group.name === "Group H").teams,
    ["Spain", "China PR", "Fiji", "Morocco"]
  );
  assert.deepEqual(
    tournament.china_matches.map(({ date, opponent, score_for, score_against, result }) => [
      date, opponent, score_for, score_against, result
    ]),
    [
      ["2026-11-20", "Spain", 0, 5, "L"],
      ["2026-11-23", "Morocco", 2, 2, "D"],
      ["2026-11-26", "Fiji", 8, 0, "W"],
      ["2026-12-01", "Serbia", 2, 4, "L"]
    ]
  );
  assert.ok(tournament.china_matches.every(({ official_source }) => official_source));
  assert.deepEqual(
    tournament.china_group_stage.standings.find(({ team }) => team === "China PR"),
    {
      team: "China PR", played: 3, wins: 1, draws: 1, losses: 1,
      goals_for: 10, goals_against: 7, goal_difference: 3, points: 4, position: 3
    }
  );
  assert.deepEqual(
    [tournament.china_knockout_match.opponent, tournament.china_knockout_match.status, tournament.china_knockout_match.kickoff_beijing],
    ["Serbia", "played", "2026-12-01 21:30"]
  );
  assert.deepEqual(
    [tournament.china_knockout_match.score, tournament.china_knockout_match.result],
    ["2-4", "L"]
  );
  assert.equal(tournament.china_participation_history.appearances_before_2026, 6);
  assert.ok(tournament.china_participation_history.finals_editions.includes("2026"));
});

test("tracks all Round-of-32 results at the update cutoff", async () => {
  const tournament = await loadTournament();
  const results = tournament.knockout_update.round_of_32_results;

  assert.equal(tournament.knockout_update.checked_at, "2026-12-12");
  assert.equal(results.length, 16);
  assert.deepEqual(
    results.map(({ home, away, score, penalty_score, winner }) => [home, away, score, penalty_score ?? null, winner]),
    [
      ["Croatia", "Uruguay", "2-2", "6-5", "Croatia"],
      ["Italy", "Tajikistan", "3-0", null, "Italy"],
      ["Brazil", "Mozambique", "5-0", null, "Brazil"],
      ["Belgium", "Saudi Arabia", "2-0", null, "Belgium"],
      ["Republic of Ireland", "Côte d'Ivoire", "0-0", "4-2", "Republic of Ireland"],
      ["Mexico", "Argentina", "1-4", null, "Argentina"],
      ["Chile", "Morocco", "1-4", null, "Morocco"],
      ["Spain", "Uzbekistan", "4-1", null, "Spain"],
      ["Australia", "Senegal", "0-2", null, "Senegal"],
      ["Mali", "Dominican Republic", "4-1", null, "Mali"],
      ["Korea Republic", "Japan", "0-3", null, "Japan"],
      ["Serbia", "China PR", "4-2", null, "Serbia"],
      ["Greece", "Ecuador", "1-1", "4-3", "Greece"],
      ["Egypt", "Colombia", "1-2", null, "Colombia"],
      ["France", "Uganda", "1-0", null, "France"],
      ["Venezuela", "Algeria", "2-0", null, "Venezuela"]
    ]
  );
});

test("records every Round-of-16 fixture and the dedicated U17 page", async () => {
  const tournament = await loadTournament();
  const [focus, page, app] = await Promise.all([
    readFile(focusUrl, "utf8"),
    readFile(new URL("../u17-world-cup.html", import.meta.url), "utf8"),
    readFile(new URL("../assets/app.js", import.meta.url), "utf8")
  ]);
  const tournamentsPage = await readFile(new URL("../tournaments.html", import.meta.url), "utf8");
  const matches = tournament.knockout_update.round_of_16_matches;

  assert.equal(matches.length, 8);
  assert.deepEqual(matches.map(({ home, away }) => [home, away]), [
    ["Italy", "Belgium"],
    ["Croatia", "Argentina"],
    ["Brazil", "Morocco"],
    ["Spain", "Republic of Ireland"],
    ["Mali", "Venezuela"],
    ["Greece", "Senegal"],
    ["Japan", "Colombia"],
    ["Serbia", "France"]
  ]);
  assert.deepEqual(matches.map(({ status, score, winner }) => [status, score ?? null, winner ?? null]), [
    ["played", "2-0", "Italy"], ["played", "2-4", "Argentina"],
    ["played", "2-0", "Brazil"], ["played", "1-0", "Spain"],
    ["played", "2-0", "Mali"], ["played", "0-1", "Senegal"],
    ["played", "2-1", "Japan"], ["played", "0-1", "France"]
  ]);
  assert.deepEqual(tournament.knockout_update.quarter_final_matches.map(({ date, home, away, status, score, penalty_score, winner }) => [date, home, away, status, score, penalty_score ?? null, winner ?? null]), [
    ["2026-12-07", "Spain", "Argentina", "played", "2-2", "4-3", "Spain"],
    ["2026-12-07", "Italy", "Brazil", "played", "0-0", "3-2", "Italy"],
    ["2026-12-07", "Mali", "Senegal", "played", "2-2", "5-6", "Senegal"],
    ["2026-12-07", "Japan", "France", "played", "0-1", null, "France"]
  ]);
  assert.deepEqual(
    tournament.knockout_update.semi_final_matches.map(({ home, away, score, penalty_score, winner }) => [
      home, away, score, penalty_score ?? null, winner
    ]),
    [["Spain", "Senegal", "0-0", "4-2", "Spain"], ["France", "Italy", "0-3", null, "Italy"]]
  );
  assert.deepEqual(
    tournament.knockout_update.final_stage_matches.map(({ date, home, away, status, venue }) => [
      date, home, away, status, venue
    ]),
    [
      ["2026-12-13", "Senegal", "France", "scheduled", "Aspire Zone Pitch 2"],
      ["2026-12-13", "Spain", "Italy", "scheduled", "Ahmad Bin Ali Stadium"]
    ]
  );
  assert.ok(focus.includes('"id": "fifa-u17-world-cup-2026"'));
  assert.match(tournamentsPage, /卡塔尔 U17 世界杯专题/);
  assert.match(page, /id="u17RoundOf16"/);
  assert.match(page, /id="u17QuarterFinals"/);
  assert.match(page, /id="u17SemiFinals"/);
  assert.match(page, /id="u17FinalStage"/);
  assert.match(page, /id="u17RoundOf32"/);
  assert.match(app, /function renderU17WorldCupPage\(/);
});

test("names the CAF qualifiers in place of the draw placeholders", async () => {
  const tournament = await loadTournament();
  const group = (name) => tournament.final_draw.groups.find((item) => item.name === name).teams;

  assert.deepEqual(group("Group B"), ["Korea Republic", "Uganda", "New Caledonia", "Ecuador"]);
  assert.deepEqual(group("Group C"), ["Argentina", "Australia", "Mozambique", "Denmark"]);
  assert.ok(!tournament.final_draw.groups.some((item) => item.teams.some((team) => /^CAF \d$/.test(team))));
  assert.equal(tournament.participants.status, "complete");
  assert.equal(tournament.participants.teams.length, 48);
  assert.equal(new Set(tournament.participants.teams.map((item) => item.team)).size, 48);
  const drawTeams = tournament.final_draw.groups.flatMap((item) => item.teams).sort();
  assert.deepEqual(tournament.participants.teams.map((item) => item.team).sort(), drawTeams);
  assert.match(tournament.source_conflict_note, /Uganda/);
});

test("keeps China's fixtures with kick-off times in both time zones", async () => {
  const tournament = await loadTournament();
  const focus = JSON.parse(await readFile(focusUrl, "utf8")).find(({ id }) => id === tournament.id);
  const [spain, morocco, fiji] = tournament.china_group_stage.fixtures;
  const spainRoster = tournament.team_rosters.find(({ country }) => country === "Spain");
  const spainFixtures = spainRoster.fixtures;
  const moroccoRoster = tournament.team_rosters.find(({ country }) => country === "Morocco");

  assert.equal(focus.status, "in-progress");
  assert.deepEqual(
    [spain.opponent, spain.status, spain.score, spain.result, spain.kickoff_local, spain.kickoff_beijing, spain.venue],
    ["Spain", "played", "0-5", "L", "17:00", "2026-11-20 22:00", "Aspire Zone Pitch 7"]
  );
  assert.deepEqual(
    spainFixtures.map(({ date, kickoff_local }) => [date, kickoff_local]),
    [
      ["2026-11-20", "17:00"],
      ["2026-11-23", "13:30"],
      ["2026-11-26", "15:00"]
    ]
  );
  assert.deepEqual(
    spainFixtures.map(({ opponent, status, score, result }) => [opponent, status, score, result]),
    [
      ["China PR", "played", "5-0", "W"],
      ["Fiji", "played", "15-0", "W"],
      ["Morocco", "played", "2-0", "W"]
    ]
  );
  assert.deepEqual(
    moroccoRoster.fixtures.map(({ opponent, status, score, result }) => [
      opponent, status, score, result
    ]),
    [
      ["Fiji", "played", "6-0", "W"],
      ["China PR", "played", "2-2", "D"],
      ["Spain", "played", "0-2", "L"]
    ]
  );
  assert.equal(
    moroccoRoster.groups.reduce((total, group) => total + group.entries.length, 0),
    21
  );
  assert.deepEqual(
    [morocco.opponent, morocco.status, morocco.score, morocco.result, morocco.kickoff_beijing],
    ["Morocco", "played", "2-2", "D", "2026-11-23 23:00"]
  );
  assert.deepEqual([fiji.status, fiji.score, fiji.kickoff_beijing], ["played", "8-0", "2026-11-26 23:00"]);
  assert.deepEqual(focus.china_group_stage.fixtures, tournament.china_group_stage.fixtures);
});

test("lists China's 25-player camp list and leaves the Spain-registered players out", async () => {
  const tournament = await loadTournament();
  const view = tournament.latest_public_roster_view;
  const entries = view.groups.flatMap((group) => group.entries);

  assert.equal(entries.length, 25);
  assert.equal(entries.filter((entry) => entry.player_id).length, 18);
  for (const missing of ["cn-xie-jin-2009", "cn-wang-xiuhao-2009", "cn-zhu-yuxuan-2009", "cn-zhang-bolin-2009"]) {
    assert.ok(!entries.some((entry) => entry.player_id === missing), missing);
  }
  assert.match(view.note.zh, /谢晋、汪修昊和门将 Zhu Yuxuan/);
});

test("covers all nine Asian teams and China's three group opponents", async () => {
  const tournament = await loadTournament();
  const rosters = tournament.team_rosters;
  const byCountry = new Map(rosters.map((team) => [team.country, team]));

  for (const country of [
    "China PR", "Japan", "Korea Republic", "Qatar", "Australia", "Uzbekistan", "Saudi Arabia", "Tajikistan", "Vietnam"
  ]) {
    assert.ok(byCountry.has(country), country);
  }
  for (const country of ["Spain", "Morocco", "Fiji"]) {
    assert.equal(byCountry.get(country).role, "group-opponent");
  }

  const count = (country) => byCountry.get(country).groups.flatMap((group) => group.entries).length;
  assert.equal(byCountry.get("Japan").squad_status, "announced-21");
  assert.equal(count("Japan"), 19);
  assert.equal(count("Qatar"), 21);
  assert.equal(count("Spain"), 21);
  for (const country of ["Australia", "Uzbekistan", "Saudi Arabia", "Tajikistan", "Vietnam"]) {
    assert.equal(byCountry.get(country).squad_status, "afc-base");
    assert.equal(count(country), 23, country);
  }
  const japanLinked = byCountry.get("Japan").groups.flatMap((group) => group.entries).filter((entry) => entry.player_id);
  assert.ok(japanLinked.every((entry) => entry.player_id.startsWith("jp-")));
  assert.ok(japanLinked.some((entry) => entry.player_id === "jp-maki-kitahara-2009"));
});

test("rejects a team roster whose fixture opponent is outside its group", async () => {
  const tournament = structuredClone(await loadTournament());
  const playerIds = new Set(
    tournament.team_rosters.flatMap((team) => team.groups.flatMap((group) => group.entries.map((entry) => entry.player_id)))
  );
  playerIds.delete(undefined);
  assert.doesNotThrow(() => validateTeamRosters(tournament, playerIds));

  tournament.team_rosters.find((team) => team.country === "Japan").fixtures[0].opponent = "Spain";
  assert.throws(() => validateTeamRosters(tournament, playerIds), /not in Group L/);
});
