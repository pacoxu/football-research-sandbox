import fs from "node:fs/promises";
import path from "node:path";
import { ensureDirectory, loadDataset, paths, writeJson } from "./lib/data-loader.mjs";
import { countOverseasStatuses, normalizeCountry } from "./lib/overseas-status.mjs";
import { buildSiteMeta } from "./lib/data-quality.mjs";
import { buildBigFiveDebutForecast } from "./lib/big-five-debut-forecast.mjs";
import { buildBigFiveU19Appearances } from "./lib/big-five-u19-appearances.mjs";
import { toPublicPlayer } from "./lib/public-site.mjs";

function isForeignRegistration(player) {
  return (
    player.registration_club?.country &&
    player.country &&
    normalizeCountry(player.registration_club.country) !== normalizeCountry(player.country)
  );
}

function comparePlayers(left, right) {
  if (left.country !== right.country) {
    return left.country.localeCompare(right.country, "zh-CN");
  }

  return left.birth_date.localeCompare(right.birth_date);
}

export async function buildSiteData({ outputDirectory = paths.site } = {}) {
  const dataset = await loadDataset();
  const generatedAt = "2026-12-12";
  const sourcePlayers = [...dataset.players].sort(comparePlayers);
  const players = sourcePlayers.map(toPublicPlayer);
  const bigFiveDebutForecast = buildBigFiveDebutForecast(
    dataset.bigFiveDebutForecast,
    sourcePlayers
  );
  const bigFiveU19Appearances = buildBigFiveU19Appearances(dataset.bigFiveU19Appearances);

  const overview = {
    generated_at: generatedAt,
    stats: {
      player_count: players.length,
      country_count: new Set(players.map((player) => player.country)).size,
      foreign_registration_count: players.filter(isForeignRegistration).length,
      china_overseas_status_counts: countOverseasStatuses(players)
    },
    tournaments: dataset.tournaments,
    projects: dataset.projects,
    overseas_history: dataset.overseasHistory,
    europe_top_leagues_japan_korea: dataset.europeTopLeaguesJapanKorea,
    big_five_cjk_squad_roles: dataset.bigFiveCjkSquadRoles,
    dossiers: dataset.dossiers,
    scouting_watchlist: dataset.scoutingWatchlist,
    tournament_archive: dataset.tournamentArchive,
    uefa_youth_league: dataset.uefaYouthLeague,
    china_men_youth_coaches: dataset.chinaMenYouthCoaches,
    china_youth_development_coaches: dataset.chinaYouthDevelopmentCoaches,
    football_stories: dataset.footballStories,
    youth_training_disputes: dataset.youthTrainingDisputes,
    china_2026_milestones: dataset.china2026Milestones,
    big_five_asian_coaches: dataset.bigFiveAsianCoaches,
    asian_coaches: dataset.asianCoaches,
    youth_development_systems: dataset.youthDevelopmentSystems,
    spain_football_system: dataset.spainFootballSystem,
    women_football: dataset.womenFootball,
    club_name_overrides: dataset.clubNameOverrides,
    tournament_name_overrides: dataset.tournamentNameOverrides
  };
  const schemaManifest = JSON.parse(
    await fs.readFile(path.join(paths.root, "data/schema/manifest.json"), "utf8")
  );
  const meta = buildSiteMeta({ dataset, overview, generatedAt, schemaManifest });

  await ensureDirectory(outputDirectory);
  await writeJson(path.join(outputDirectory, "players.json"), players);
  await writeJson(path.join(outputDirectory, "overview.json"), overview);
  await writeJson(path.join(outputDirectory, "meta.json"), meta);
  await writeJson(
    path.join(outputDirectory, "big-five-debut-forecast.json"),
    bigFiveDebutForecast
  );
  if (bigFiveU19Appearances) {
    await writeJson(
      path.join(outputDirectory, "big-five-u19-appearances.json"),
      bigFiveU19Appearances
    );
  }

  return {
    players,
    overview,
    meta,
    bigFiveDebutForecast,
    bigFiveU19Appearances
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = await buildSiteData();
  console.log(
    `Built site data with ${result.players.length} players and ${result.overview.tournaments.length} tournament snapshots.`
  );
}
