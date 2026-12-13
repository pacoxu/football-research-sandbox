import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BIG_FIVE_LEAGUES } from "./lib/big-five-u19-appearances.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT_PATH = path.join(ROOT, "data/raw/big-five-u19-appearances.json");
const SITE_API = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const CORE_API = "https://sports.core.api.espn.com/v2/sports/soccer/leagues";
const SEASON_START_YEAR = 2026;
const DEFAULT_MIN_BIRTH_YEAR = 2007;
const CONCURRENCY = Number(process.env.ESPN_CONCURRENCY ?? 6);

function parseArgs(argv) {
  const options = {
    asOf: new Date().toISOString().slice(0, 10),
    cacheDir: null,
    output: OUTPUT_PATH,
    minBirthYear: DEFAULT_MIN_BIRTH_YEAR
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--as-of") options.asOf = argv[++index];
    else if (arg === "--cache-dir") options.cacheDir = argv[++index];
    else if (arg === "--output") options.output = path.resolve(argv[++index]);
    else if (arg === "--min-birth-year") options.minBirthYear = Number(argv[++index]);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(options.asOf)) throw new Error(`Invalid --as-of ${options.asOf}`);
  return options;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchJson(url, cacheDir) {
  const cachePath = cacheDir
    ? path.join(cacheDir, `${url.replace(/^https?:\/\//, "").replace(/[^a-z0-9.-]+/gi, "_")}.json`)
    : null;
  if (cachePath) {
    try {
      return JSON.parse(await fs.readFile(cachePath, "utf8"));
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  }
  let lastError;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(30_000)
      });
      if (response.ok) {
        const payload = await response.json();
        if (cachePath) {
          await fs.mkdir(cacheDir, { recursive: true });
          await fs.writeFile(cachePath, JSON.stringify(payload));
        }
        return payload;
      }
      lastError = new Error(`HTTP ${response.status} for ${url}`);
      if (response.status !== 429 && response.status < 500) throw lastError;
    } catch (error) {
      lastError = error;
    }
    await sleep(1_000 * (attempt + 1));
  }
  throw lastError;
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

function seasonMonths(asOf) {
  const months = [];
  const end = asOf.slice(0, 7).replace("-", "");
  for (let year = SEASON_START_YEAR; year <= SEASON_START_YEAR + 1; year += 1) {
    for (let month = 1; month <= 12; month += 1) {
      const key = `${year}${String(month).padStart(2, "0")}`;
      if (key >= `${SEASON_START_YEAR}07` && key <= end) months.push(key);
    }
  }
  return months;
}

export function parseClockMinute(clock, period) {
  const match = String(clock?.displayValue ?? "").match(/^(\d+)/);
  let minute = match ? Number(match[1]) : Math.ceil(Number(clock?.value ?? 0) / 60);
  if (period === 1) minute = Math.min(minute, 45);
  return Math.min(Math.max(minute, 0), 90);
}

function statValue(stats, name) {
  return Number(stats?.find((stat) => stat.name === name)?.value ?? 0);
}

export function extractMatchAppearances(summary) {
  const competition = summary.header?.competitions?.[0];
  const eventId = String(summary.header?.id ?? competition?.id ?? "");
  const date = String(competition?.date ?? "").slice(0, 10);
  const timeline = new Map();
  const touch = (athleteId) => {
    if (!timeline.has(athleteId)) timeline.set(athleteId, { in: null, out: null });
    return timeline.get(athleteId);
  };
  for (const event of summary.keyEvents ?? []) {
    const type = String(event.type?.type ?? "");
    const participants = event.participants ?? [];
    const minute = parseClockMinute(event.clock, Number(event.period?.number ?? 2));
    if (type === "substitution" && participants.length >= 2) {
      touch(String(participants[0].athlete.id)).in = minute;
      const out = touch(String(participants[1].athlete.id));
      out.out = out.out === null ? minute : Math.min(out.out, minute);
    } else if (type.includes("red") && participants.length >= 1) {
      const sentOff = touch(String(participants[0].athlete.id));
      sentOff.out = sentOff.out === null ? minute : Math.min(sentOff.out, minute);
    }
  }

  const appearances = [];
  for (const side of summary.rosters ?? []) {
    for (const entry of side.roster ?? []) {
      const starter = entry.starter === true;
      const subbedIn = entry.subbedIn === true;
      if (!starter && !subbedIn) continue;
      const athleteId = String(entry.athlete.id);
      const events = timeline.get(athleteId) ?? { in: null, out: null };
      let minutes = null;
      if (starter) {
        minutes = events.out ?? 90;
      } else if (events.in !== null) {
        minutes = Math.max((events.out ?? 90) - events.in, 0);
      }
      appearances.push({
        event_id: eventId,
        date,
        athlete_id: athleteId,
        athlete_name: entry.athlete.displayName,
        team_id: String(side.team?.id ?? ""),
        team_name: side.team?.displayName ?? "",
        starter,
        minutes,
        goals: statValue(entry.stats, "totalGoals"),
        assists: statValue(entry.stats, "goalAssists")
      });
    }
  }
  return appearances;
}

async function listCompletedEvents(league, asOf, cacheDir) {
  const events = new Map();
  for (const month of seasonMonths(asOf)) {
    const payload = await fetchJson(`${SITE_API}/${league.espn_slug}/scoreboard?dates=${month}`, null);
    for (const event of payload.events ?? []) {
      const completed = event.status?.type?.completed === true;
      const date = String(event.date ?? "").slice(0, 10);
      const season = Number(event.season?.year ?? SEASON_START_YEAR);
      if (completed && season === SEASON_START_YEAR && date <= asOf) events.set(String(event.id), date);
    }
  }
  return [...events.entries()].map(([id, date]) => ({ id, date })).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

async function loadRosterProfiles(league, cacheDir) {
  const profiles = new Map();
  const teamsPayload = await fetchJson(`${SITE_API}/${league.espn_slug}/teams`, null);
  const teams = teamsPayload.sports?.[0]?.leagues?.[0]?.teams?.map((item) => item.team) ?? [];
  await mapLimit(teams, CONCURRENCY, async (team) => {
    const roster = await fetchJson(`${SITE_API}/${league.espn_slug}/teams/${team.id}/roster`, null);
    for (const athlete of roster.athletes ?? []) {
      profiles.set(String(athlete.id), {
        birth_date: athlete.dateOfBirth ? String(athlete.dateOfBirth).slice(0, 10) : null,
        nationality: athlete.citizenship ?? null,
        position: athlete.position?.abbreviation ?? null
      });
    }
  });
  return profiles;
}

async function loadAthleteProfile(league, athleteId, cacheDir) {
  try {
    const athlete = await fetchJson(`${CORE_API}/${league.espn_slug}/athletes/${athleteId}`, cacheDir);
    return {
      birth_date: athlete.dateOfBirth ? String(athlete.dateOfBirth).slice(0, 10) : null,
      nationality: athlete.citizenship ?? null,
      position: athlete.position?.abbreviation ?? null
    };
  } catch {
    return { birth_date: null, nationality: null, position: null };
  }
}

function aggregate(appearances) {
  const rows = new Map();
  for (const appearance of appearances) {
    const key = `${appearance.athlete_id}:${appearance.team_id}`;
    if (!rows.has(key)) {
      rows.set(key, {
        athlete_id: appearance.athlete_id,
        name: appearance.athlete_name,
        team_id: appearance.team_id,
        club: appearance.team_name,
        appearances: 0,
        starts: 0,
        sub_appearances: 0,
        minutes: 0,
        minutes_unresolved_matches: 0,
        goals: 0,
        assists: 0,
        first_appearance: appearance.date,
        last_appearance: appearance.date
      });
    }
    const row = rows.get(key);
    row.appearances += 1;
    if (appearance.starter) row.starts += 1;
    else row.sub_appearances += 1;
    if (appearance.minutes === null) row.minutes_unresolved_matches += 1;
    else row.minutes += appearance.minutes;
    row.goals += appearance.goals;
    row.assists += appearance.assists;
    if (appearance.date < row.first_appearance) row.first_appearance = appearance.date;
    if (appearance.date > row.last_appearance) row.last_appearance = appearance.date;
  }
  return [...rows.values()];
}

function playerSlug(name) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

async function readBirthDateOverrides(outputPath) {
  for (const candidate of [outputPath, OUTPUT_PATH]) {
    try {
      const previous = JSON.parse(await fs.readFile(candidate, "utf8"));
      return previous.birth_date_overrides ?? [];
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  }
  return [];
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const birthDateOverrides = await readBirthDateOverrides(options.output);
  const overridesById = new Map(birthDateOverrides.map((item) => [item.espn_athlete_id, item]));
  const leagues = [];
  const players = [];
  const unresolved = [];

  for (const league of BIG_FIVE_LEAGUES) {
    const events = await listCompletedEvents(league, options.asOf, options.cacheDir);
    const summaries = await mapLimit(events, CONCURRENCY, (event) =>
      fetchJson(`${SITE_API}/${league.espn_slug}/summary?event=${event.id}`, options.cacheDir)
    );
    const appearances = summaries.flatMap(extractMatchAppearances);
    const rows = aggregate(appearances);
    const profiles = await loadRosterProfiles(league, options.cacheDir);
    const missing = [...new Set(rows.map((row) => row.athlete_id))].filter(
      (athleteId) => !profiles.get(athleteId)?.birth_date
    );
    await mapLimit(missing, CONCURRENCY, async (athleteId) => {
      const profile = await loadAthleteProfile(league, athleteId, options.cacheDir);
      profiles.set(athleteId, { ...profiles.get(athleteId), ...Object.fromEntries(Object.entries(profile).filter(([, value]) => value)) });
    });

    let u19Count = 0;
    for (const row of rows) {
      const override = overridesById.get(row.athlete_id);
      const profile = { ...profiles.get(row.athlete_id) };
      if (override) {
        profile.birth_date = override.birth_date;
        profile.nationality = profile.nationality ?? override.nationality ?? null;
        profile.position = profile.position ?? override.position ?? null;
      }
      if (!profile.birth_date) {
        unresolved.push({ league_id: league.id, athlete_id: row.athlete_id, name: row.name, club: row.club, appearances: row.appearances });
        continue;
      }
      const birthYear = Number(profile.birth_date.slice(0, 4));
      if (birthYear < options.minBirthYear) continue;
      u19Count += 1;
      const { athlete_id: athleteId, team_id: teamId, minutes_unresolved_matches: unresolvedMinutes, ...stats } = row;
      players.push({
        id: `${league.id}-${playerSlug(row.name)}-${athleteId}`,
        espn_athlete_id: athleteId,
        name: row.name,
        birth_date: profile.birth_date,
        birth_year: birthYear,
        birth_date_source: override ? "transfermarkt" : "espn",
        nationality: profile.nationality ?? null,
        position: profile.position ?? null,
        league_id: league.id,
        espn_team_id: teamId,
        ...stats,
        minutes_unresolved_matches: unresolvedMinutes,
        source_url: `https://www.espn.com/soccer/player/_/id/${athleteId}`,
        ...(override?.source_url ? { birth_date_source_url: override.source_url } : {})
      });
    }

    const lastMatchDate = events.at(-1)?.date ?? null;
    leagues.push({
      ...league,
      completed_matches: events.length,
      first_match_date: events[0]?.date ?? null,
      last_match_date: lastMatchDate,
      players_with_appearances: rows.length,
      u19_players: u19Count
    });
    console.log(`${league.name_en}: ${events.length} matches, ${rows.length} player-club rows, ${u19Count} born ${options.minBirthYear}+`);
  }

  players.sort(
    (a, b) => b.minutes - a.minutes || b.appearances - a.appearances || a.name.localeCompare(b.name)
  );
  const dataset = {
    schema_version: 1,
    id: "big-five-u19-appearances-2026-27",
    season: "2026/27",
    checked_at: options.asOf,
    cohort: { min_birth_year: options.minBirthYear },
    competition_scope: "league_only",
    source: {
      label: "ESPN match summaries, team rosters and athlete profiles",
      url: "https://www.espn.com/soccer/"
    },
    leagues,
    birth_date_overrides: birthDateOverrides,
    unresolved_birth_dates: unresolved,
    players
  };
  await fs.writeFile(options.output, `${JSON.stringify(dataset, null, 2)}\n`);
  console.log(`Wrote ${players.length} players to ${path.relative(ROOT, options.output)}; unresolved birth dates: ${unresolved.length}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
