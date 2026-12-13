export const BIG_FIVE_LEAGUES = [
  { id: "premier-league", espn_slug: "eng.1", name_zh: "英超", name_en: "Premier League" },
  { id: "laliga", espn_slug: "esp.1", name_zh: "西甲", name_en: "LaLiga" },
  { id: "serie-a", espn_slug: "ita.1", name_zh: "意甲", name_en: "Serie A" },
  { id: "bundesliga", espn_slug: "ger.1", name_zh: "德甲", name_en: "Bundesliga" },
  { id: "ligue-1", espn_slug: "fra.1", name_zh: "法甲", name_en: "Ligue 1" }
];

const BIRTH_DATE_SOURCES = new Set(["espn", "transfermarkt"]);

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function isIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ""));
}

function isCount(value) {
  return Number.isInteger(value) && value >= 0;
}

export function validateBigFiveU19Appearances(input) {
  if (!input) return;
  const label = "big-five-u19-appearances";
  assert(input.schema_version === 1, `${label}: unsupported schema_version`);
  assert(isIsoDate(input.checked_at), `${label}: invalid checked_at`);
  assert(input.competition_scope === "league_only", `${label}: competition_scope must be league_only`);
  const minBirthYear = input.cohort?.min_birth_year;
  assert(Number.isInteger(minBirthYear), `${label}: cohort.min_birth_year must be an integer`);

  const leagueIds = BIG_FIVE_LEAGUES.map((league) => league.id);
  assert(
    JSON.stringify(input.leagues.map((league) => league.id)) === JSON.stringify(leagueIds),
    `${label}: leagues must be ${leagueIds.join(", ")} in order`
  );
  assert(
    input.unresolved_birth_dates.length === 0,
    `${label}: ${input.unresolved_birth_dates.length} appearing players lack a birth date; add birth_date_overrides and resync`
  );

  const overrides = new Map();
  for (const override of input.birth_date_overrides) {
    assert(!overrides.has(override.espn_athlete_id), `${label}: duplicate override ${override.espn_athlete_id}`);
    assert(isIsoDate(override.birth_date), `${label}: invalid override birth_date for ${override.espn_athlete_id}`);
    assert(/^https:\/\//.test(override.source_url ?? ""), `${label}: override ${override.espn_athlete_id} needs source_url`);
    overrides.set(override.espn_athlete_id, override);
  }

  const ids = new Set();
  const leagueCounts = new Map(leagueIds.map((id) => [id, 0]));
  for (const player of input.players) {
    const where = `${label}: ${player.id}`;
    assert(!ids.has(player.id), `${label}: duplicate player id ${player.id}`);
    ids.add(player.id);
    assert(leagueCounts.has(player.league_id), `${where} has unknown league_id ${player.league_id}`);
    leagueCounts.set(player.league_id, leagueCounts.get(player.league_id) + 1);
    assert(isIsoDate(player.birth_date), `${where} has invalid birth_date`);
    assert(player.birth_year === Number(player.birth_date.slice(0, 4)), `${where} birth_year does not match birth_date`);
    assert(player.birth_year >= minBirthYear, `${where} is born before ${minBirthYear}`);
    assert(BIRTH_DATE_SOURCES.has(player.birth_date_source), `${where} has unknown birth_date_source`);
    const override = overrides.get(player.espn_athlete_id);
    if (player.birth_date_source === "transfermarkt") {
      assert(override?.birth_date === player.birth_date, `${where} birth date must match its override`);
      assert(player.birth_date_source_url === override.source_url, `${where} must cite its override source`);
    } else {
      assert(!override, `${where} has an override but is marked as ESPN-sourced`);
    }
    for (const field of ["appearances", "starts", "sub_appearances", "minutes", "goals", "assists", "minutes_unresolved_matches"]) {
      assert(isCount(player[field]), `${where} has invalid ${field}`);
    }
    assert(player.appearances > 0, `${where} has no appearances`);
    assert(player.starts + player.sub_appearances === player.appearances, `${where} starts + sub_appearances != appearances`);
    assert(player.minutes <= player.appearances * 90, `${where} has more minutes than 90 per appearance`);
    assert(
      isIsoDate(player.first_appearance) &&
        isIsoDate(player.last_appearance) &&
        player.first_appearance <= player.last_appearance &&
        player.last_appearance <= input.checked_at,
      `${where} has invalid appearance dates`
    );
  }

  for (const league of input.leagues) {
    assert(
      leagueCounts.get(league.id) === league.u19_players,
      `${label}: ${league.id} u19_players ${league.u19_players} != ${leagueCounts.get(league.id)} player rows`
    );
    assert(isCount(league.completed_matches), `${label}: ${league.id} has invalid completed_matches`);
  }
}

export function buildBigFiveU19Appearances(input) {
  if (!input) return null;
  validateBigFiveU19Appearances(input);
  const players = input.players.map(({ espn_team_id: _teamId, ...player }) => player);
  const birthYears = {};
  for (const player of players) {
    birthYears[player.birth_year] = (birthYears[player.birth_year] ?? 0) + 1;
  }
  return {
    schema_version: 1,
    id: input.id,
    season: input.season,
    checked_at: input.checked_at,
    cohort: input.cohort,
    competition_scope: input.competition_scope,
    source: input.source,
    summary: {
      player_rows: players.length,
      unique_players: new Set(players.map((player) => player.espn_athlete_id)).size,
      birth_years: birthYears,
      transfermarkt_birth_dates: players.filter((player) => player.birth_date_source === "transfermarkt").length
    },
    leagues: input.leagues.map(({ espn_slug: _slug, ...league }) => league),
    players
  };
}
