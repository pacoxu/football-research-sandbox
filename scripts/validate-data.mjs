import fs from "node:fs/promises";
import path from "node:path";
import { loadDataset, paths } from "./lib/data-loader.mjs";
import { MARKET_VALUE_STATUSES } from "./lib/market-values.mjs";
import {
  countOverseasStatuses,
  getChinaOverseasStatusErrors,
  hasForeignRegistration,
  normalizeCountry
} from "./lib/overseas-status.mjs";
import { validateJsonSchemas } from "./validate-json-schemas.mjs";
import { loadForecastInput, validateForecastInput } from "./lib/world-cup-forecast.mjs";
import { validateBigFiveDebutForecastInput } from "./lib/big-five-debut-forecast.mjs";
import { validateBigFiveU19Appearances } from "./lib/big-five-u19-appearances.mjs";
import { validateSpainFootballSystem } from "./lib/spain-football-system.mjs";
import { validateWomenFootball } from "./lib/women-football.mjs";
import { normalizeClubForComparison } from "../assets/overseas-registration.js";

const requiredPlayerFields = [
  "id",
  "name",
  "local_name",
  "names",
  "country",
  "birth_date",
  "age_band",
  "primary_position",
  "registration_club",
  "training_pathway",
  "focus_tags",
  "tournament_participation",
  "external_links",
  "verification"
];

const allowedVerificationStatuses = new Set([
  "verified",
  "mixed-source",
  "provisional",
  "needs-review",
  "conflict",
  "stale",
  "rejected"
]);

const allowedExternalLinkTypes = new Set([
  "official",
  "club",
  "stats",
  "news",
  "wikipedia",
  "transfermarkt",
  "school",
  "profile",
  "match",
  "reference"
]);

const allowedSquadStatuses = new Set([
  "registered",
  "tracked",
  "pending-transfer",
  "called-up",
  "selected",
  "withdrawn",
  "unknown",
  "used"
]);

const chinaDomestic2026CompetitionIds = new Set([
  "csl-2026",
  "china-league-one-2026",
  "china-league-two-2026",
  "cfa-cup-2026",
  "china-u21-league-2026",
  "china-champions-league-2026"
]);
const allowedChinaDomesticCompetitionLevels = new Set([
  "senior-top-flight",
  "senior-second-tier",
  "senior-third-tier",
  "senior-cup",
  "youth-u21",
  "senior-amateur-fourth-tier"
]);
const allowedParticipationStatisticsStatuses = new Set(["complete", "partial"]);

const allowedRegistrationClubStatuses = new Set(["current", "tournament-snapshot"]);
const allowedPlayerRosterStatuses = new Set([
  "final-squad",
  "later-camp-callup",
  "replaced-before-match",
  "tournament-squad",
  "tournament-replacement",
  "withdrawn/unused"
]);

const historicalChinaPlayerStatTournamentIds = new Set([
  "fifa-world-cup-2002",
  "fifa-u20-world-cup-1983",
  "fifa-u16-world-championship-1985",
  "fifa-u20-world-cup-1985",
  "fifa-u16-world-championship-1989",
  "fifa-u17-world-championship-1991",
  "fifa-u17-world-championship-1993",
  "fifa-u20-world-cup-1997",
  "fifa-u20-world-cup-2001",
  "fifa-u17-world-championship-2003",
  "fifa-u17-world-cup-2005",
  "fifa-u20-world-cup-2005"
]);

const historicalYouthPlayerStatFields = [
  "appearances",
  "starts",
  "substitute_appearances",
  "minutes",
  "goals"
];

const allowedSourceLayerTypes = new Set([
  "afc-registration",
  "national-fa-profile",
  "club-academy-profile",
  "school-profile",
  "university-profile",
  "club-profile",
  "league-registration",
  "match-report"
]);

const allowedSourceLayerConfidence = new Set(["high", "medium", "low"]);

const allowedAcademyCurrentStatuses = new Set([
  "active-first-team",
  "active-reserve",
  "active-professional",
  "retired-coach",
  "retired",
  "youth-development",
  "needs-review"
]);

const allowedOrganizationTypes = new Set([
  "high-school",
  "club-academy",
  "community-club",
  "university",
  "professional-club",
  "military-service-club",
  "overseas-academy",
  "national-academy",
  "provincial-youth-team",
  "city-representative-team",
  "football-school",
  "professional-club-unspecified"
]);

const nativeNameAuditCountries = new Set(["China PR", "Japan", "Korea Republic", "Uzbekistan"]);
const allowedNativeVerificationStatuses = new Set(["verified", "unresolved"]);
const allowedNativeLanguageTags = new Set(["zh-Hans", "ja-Jpan", "ko-Kore", "uz-Latn", "uz-Cyrl"]);

const allowedYouthCompetitionTypes = new Set([
  "league-pyramid",
  "league-final",
  "school-cup",
  "club-cup",
  "university-league",
  "university-cup",
  "professional-bridge",
  "school-league",
  "school-championship",
  "club-league",
  "talent-development-program",
  "academy-certification",
  "club-development-program",
  "player-development-framework",
  "regional-city-league"
]);

const issue16DeepSampleIds = new Set([
  // AFC U17 2026 samples were rebuilt from the AFC final registration on 2026-11-13;
  // the Japan ones carry the JFA squad page as their independent layer.
  "jp-maki-kitahara-2009",
  "jp-yuzo-takeuchi-2010",
  "jp-koki-kurahashi-2009",
  "jp-masataka-kobayashi-2005",
  "jp-kaito-tsuchiya-2006",
  "jp-kosei-ogura-2005",
  "kr-moon-hyunho-2003",
  "kr-bae-hyunseo-2005",
  "kr-lee-chanouk-2003",
  "kr-kim-taewon-2005",
  "kr-kim-yonghak-2003",
  "jp-anthony-udemba-motosuna-2009",
  "jp-tomoyasu-hamasaki-2005"
]);

const issue47DeepSampleIds = new Set([
  "au-steven-hall-2005",
  "au-panagiotis-kikianis-2005",
  "au-paul-okon-engstler-2005",
  "au-luka-jovanovic-2005"
]);

const issue48DeepSampleIds = new Set([
  "au-charlie-wilson-papps-2009",
  "au-miles-milliner-2009",
  "au-oliver-ocarroll-2009",
  "au-akeem-gerald-2010"
]);

const completeSquadExpectations = new Map([
  ["IR Iran|afc-u17-2025", 23],
  ["Thailand|afc-u17-2025", 23],
  ["Australia|afc-u20-2025", 23],
  ["IR Iran|afc-u20-2025", 23],
  ["Thailand|afc-u20-2025", 23],
  ["Uzbekistan|afc-u20-2025", 23],
  ["Qatar|afc-u23-2024", 23],
  ["Saudi Arabia|afc-u23-2024", 23],
  ["Thailand|afc-u23-2024", 23],
  ["Uzbekistan|afc-u23-2024", 23],
  ["IR Iran|afc-u23-2026", 23],
  ["Qatar|afc-u23-2026", 23],
  ["Saudi Arabia|afc-u23-2026", 23],
  ["Thailand|afc-u23-2026", 23],
  ["Uzbekistan|afc-u23-2026", 23],
  ["Australia|afc-u17-2026", 23],
  ["Uzbekistan|afc-u17-2026", 23]
]);

const notApplicableSquadExpectations = new Set([
  "IR Iran|afc-u23-2024",
  "IR Iran|afc-u17-2026"
]);

const allowedComparisonRosterStatuses = new Set([
  "complete-final-registration",
  "not-applicable"
]);
const expectedPartialComparisonCandidateIds = new Set([
  "la-wig-naga-2034-cup-2026",
  "th-asia-future-stars-2034-cup-2026"
]);
const allowedComparisonCandidateEntityTypes = new Set(["club-academy", "invitational-select"]);

const allowedTournamentSourceVersionTypes = new Set([
  "afc-final-registration",
  "afc-final-report",
  "afc-final-draw",
  "afc-technical-report",
  "afc-match-report",
  "afc-match-schedule",
  "afc-tournament-home",
  "cfa-match-schedule",
  "afc-stats-archive",
  "fifa-report",
  "official-match-report",
  "official-match-record",
  "trusted-match-database",
  "wikipedia-secondary",
  "secondary-stats",
  "news-secondary"
]);

const allowedTournamentParticipantStatuses = new Set(["complete", "partial", "cancelled-snapshot"]);
const allowedTournamentEntryStatuses = new Set(["host", "qualified", "participant"]);
const allowedTournamentDrawStatuses = new Set(["complete", "pending", "cancelled"]);
const allowedTournamentBroadcastStatuses = new Set(["complete", "partial", "unavailable"]);
const allowedTournamentTicketingStatuses = new Set(["announced", "on-sale", "closed", "unavailable"]);

const allowedAsianCoachCompetitionScopes = new Set([
  "europe_non_big_five_top_flight",
  "afc_senior_national_team",
  "afc_youth_national_team",
  "asian_top_flight_club",
  "afc_continental_club"
]);

const allowedAsianCoachRoleTypes = new Set([
  "head_coach",
  "caretaker_head_coach",
  "interim_head_coach"
]);

const allowedAsianCoachRoleScopes = new Set([
  "club_first_team",
  "senior_national_team",
  "youth_national_team"
]);

const allowedAsianCoachTeamTypes = new Set([
  "club",
  "senior_national_team",
  "youth_national_team"
]);

const allowedAsianCoachSpellTypes = new Set(["permanent", "caretaker", "interim"]);
const allowedAsianCoachSourceTypes = new Set([
  "association-announcement",
  "club-announcement",
  "league-profile",
  "competition-record",
  "secondary-crosscheck"
]);
const allowedAsianCoachCountedScopes = new Set([
  "afc_member_association",
  "geographic_broad",
  "uefa_asian_boundary",
  "dual_nationality_watch"
]);
const allowedAsianCoachConfidence = new Set(["high", "medium", "low"]);
const allowedAsianCoachRecordAuditStatuses = new Set(["complete", "pending"]);

const allowedChinaYouthCoachOrganizationTypes = new Set([
  "campus-school",
  "private-academy",
  "independent-base",
  "professional-academy",
  "independent-project",
  "sports-school"
]);

const allowedChinaYouthCoachSourceTypes = new Set([
  "official-association",
  "official-school",
  "official-club",
  "government",
  "state-media",
  "league",
  "secondary-media",
  "self-published",
  "official-foundation"
]);

const allowedChinaYouthCoachPeriodStatuses = new Set([
  "current-reported",
  "current-verified",
  "former",
  "confirmed-2025"
]);

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function isIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function validateTournamentLifecycle(tournament, referenceDate) {
  assert(isIsoDate(referenceDate), `Invalid tournament lifecycle reference date: ${referenceDate}`);
  const start = tournament.date_range?.start ?? null;
  if (tournament.status === "upcoming" && isIsoDate(start)) {
    assert(
      start >= referenceDate,
      `Started upcoming tournament: ${tournament.id} (upcoming, started ${start})`
    );
    return;
  }
  const activeStatuses = new Set(["ongoing", "in-progress"]);
  if (!activeStatuses.has(tournament.status) || tournament.date_range?.end === null) {
    return;
  }

  assert(
    isIsoDate(tournament.date_range?.end),
    `Invalid tournament lifecycle end date: ${tournament.id} (${tournament.status}, ${tournament.date_range?.end})`
  );
  assert(
    tournament.date_range.end >= referenceDate,
    `Expired active tournament: ${tournament.id} (${tournament.status}, ended ${tournament.date_range.end})`
  );
}

const LIFECYCLE_MODES = new Set(["error", "warn"]);
const PENDING_MATCH_STATUSES = new Set(["scheduled", "reported-schedule"]);

// Tournaments tracked in both tournaments.json and tournament-archive.json must
// tell the same story; otherwise a detail page mixes a closed headline with an open status.
export function validateFocusArchiveConsistency(tournaments, archive) {
  const archiveById = new Map(archive.map((entry) => [entry.id, entry]));
  for (const tournament of tournaments) {
    const archived = archiveById.get(tournament.id);
    if (!archived) {
      continue;
    }
    assert(
      archived.status === tournament.status,
      `Tournament status differs between tournaments.json and tournament-archive.json: ${tournament.id} (${tournament.status} vs ${archived.status})`
    );
    for (const field of ["start", "end"]) {
      const focusValue = tournament.date_range?.[field] ?? null;
      const archiveValue = archived.date_range?.[field] ?? null;
      assert(
        focusValue === archiveValue,
        `Tournament ${field} date differs between tournaments.json and tournament-archive.json: ${tournament.id} (${focusValue} vs ${archiveValue})`
      );
    }
  }
}

// Matches dated before the reference date must not stay unplayed or TBD.
export function findStaleScheduledMatches(dataset, referenceDate) {
  assert(isIsoDate(referenceDate), `Invalid stale-match reference date: ${referenceDate}`);
  const issues = [];
  const isPast = (date) => isIsoDate(date) && date < referenceDate;

  for (const tournament of dataset.tournamentArchive ?? []) {
    for (const match of tournament.china_matches ?? []) {
      if (isPast(match.date) && !["W", "D", "L"].includes(match.result)) {
        issues.push(`Past archive match without a result: ${tournament.id} ${match.date} vs ${match.opponent}`);
      }
    }
  }
  for (const tournament of dataset.tournaments ?? []) {
    for (const fixture of tournament.china_group_stage?.fixtures ?? []) {
      if (isPast(fixture.date) && PENDING_MATCH_STATUSES.has(fixture.status)) {
        issues.push(`Past fixture still ${fixture.status}: ${tournament.id} ${fixture.date} vs ${fixture.opponent}`);
      }
    }
  }
  for (const match of dataset.womenFootball?.u17_world_cup?.china_2026?.matches ?? []) {
    if (isPast(match.date) && match.played === false) {
      issues.push(`Past women's match still unplayed: ${match.id} ${match.date}`);
    }
  }
  const coaches = dataset.chinaMenYouthCoaches;
  const camps = [
    ["senior", coaches?.senior_men_window?.latest_camp],
    ...(coaches?.team_cycles ?? []).map((cycle) => [cycle.team_label, cycle.latest_camp])
  ];
  for (const [label, camp] of camps) {
    for (const match of camp?.matches ?? []) {
      if (isPast(match.date) && PENDING_MATCH_STATUSES.has(match.status)) {
        issues.push(`Past camp match still ${match.status}: ${label} ${match.date} vs ${match.opponent}`);
      }
    }
  }
  return issues;
}

export function reportLifecycleIssues(allIssues, mode = "error") {
  assert(LIFECYCLE_MODES.has(mode), `Invalid lifecycle mode: ${mode}`);
  // The same event can be flagged from tournaments.json and the archive.
  const issues = [...new Set(allIssues)];
  if (issues.length === 0) {
    return;
  }
  if (mode === "error") {
    throw new Error(
      `Stale lifecycle data (${issues.length}). Update the records or run with LIFECYCLE_CHECK=warn:\n- ${issues.join("\n- ")}`
    );
  }
  for (const issue of issues) {
    if (process.env.GITHUB_ACTIONS === "true") {
      console.log(`::warning title=Stale data::${issue}`);
    } else {
      console.warn(`warning: ${issue}`);
    }
  }
}

function normalizeIdentityName(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

function getIdentityKeys(player) {
  const names = [
    player.name,
    player.local_name,
    player.names?.zh,
    player.names?.en,
    player.names?.native,
    player.names?.ja,
    player.names?.ko
  ];
  return [...new Set(names.map(normalizeIdentityName).filter(Boolean))].map(
    (name) => `${player.birth_date}|${name}`
  );
}

function validateExternalLink(link, label) {
  assert(typeof link === "object" && link !== null, `Invalid external link on ${label}`);
  assert(
    allowedExternalLinkTypes.has(link.type),
    `Invalid external link type "${link.type}" on ${label}`
  );
  assert(typeof link.label === "string" && link.label.length > 0, `Missing external link label on ${label}`);
  assert(/^https?:\/\//.test(link.url), `Invalid external link url on ${label}`);
}

function validateSourceLayer(layer, label) {
  assert(typeof layer === "object" && layer !== null, `Invalid source layer on ${label}`);
  assert(
    allowedSourceLayerTypes.has(layer.type),
    `Invalid source layer type "${layer.type}" on ${label}`
  );
  assert(typeof layer.label === "string" && layer.label.length > 0, `Missing source layer label on ${label}`);
  assert(/^https?:\/\//.test(layer.url), `Invalid source layer url on ${label}`);
  assert(isIsoDate(layer.checked_at), `Invalid source layer checked_at on ${label}`);
  assert(
    allowedSourceLayerConfidence.has(layer.confidence),
    `Invalid source layer confidence "${layer.confidence}" on ${label}`
  );
  assert(typeof layer.claim === "string" && layer.claim.length > 0, `Missing source layer claim on ${label}`);
  assert(Array.isArray(layer.fields) && layer.fields.length > 0, `Invalid source layer fields on ${label}`);
  for (const field of layer.fields) {
    assert(typeof field === "string" && field.length > 0, `Invalid source layer field on ${label}`);
  }
  if (["school-profile", "club-academy-profile", "university-profile", "club-profile"].includes(layer.type)) {
    assert(
      !layer.url.includes("assets.the-afc.com"),
      `Organization source layer must not reuse an AFC document on ${label}`
    );
  }
}

function validateLocalizedText(value, label) {
  assert(typeof value === "object" && value !== null, `Invalid localized text on ${label}`);
  assert(typeof value.zh === "string" && value.zh.length > 0, `Missing Chinese text on ${label}`);
  assert(typeof value.en === "string" && value.en.length > 0, `Missing English text on ${label}`);
}

function validateOrganizationReference(value, label) {
  assert(typeof value === "object" && value !== null, `Invalid organization reference on ${label}`);
  assert(typeof value.name === "string" && value.name.length > 0, `Missing organization name on ${label}`);
  assert(typeof value.country === "string" && value.country.length > 0, `Missing organization country on ${label}`);
}

const youthProjectDossierIds = new Set([
  "donglu-football-boys",
  "wanda-spain-plan",
  "genbao-football-base",
  "evergrande-football-school",
  "luneng-football-school",
  "olympic-stars-germany",
  "500-star-portugal",
  "qingdao-west-coast-academy"
]);
const allowedDossierRelationships = new Set([
  "development-core", "batch-participant", "short-training", "tournament-only",
  "partner-player", "project-adjacent", "prediction-only"
]);

function validateYouthProjectDossier(dossier, playerIds) {
  assert(dossier.schema_version === 2, `Unsupported youth dossier schema: ${dossier.id}`);
  assert(isIsoDate(dossier.source_checked_at), `Invalid source_checked_at: ${dossier.id}`);
  assert(Array.isArray(dossier.people), `Missing dossier people: ${dossier.id}`);
  assert(Array.isArray(dossier.event_records), `Missing dossier event records: ${dossier.id}`);
  assert(Array.isArray(dossier.program_metrics), `Missing dossier program metrics: ${dossier.id}`);

  const people = new Map();
  for (const person of dossier.people) {
    const label = `${dossier.id}/${person.id}`;
    assert(person.id && person.name && person.local_name && person.role, `Invalid dossier person: ${label}`);
    assert(!people.has(person.id), `Duplicate dossier person: ${label}`);
    people.set(person.id, person);
    if (person.player_id) assert(playerIds.has(person.player_id), `Unknown linked player on ${label}: ${person.player_id}`);
    const status = person.current_status;
    assert(status && allowedAcademyCurrentStatuses.has(status.category), `Invalid current status on ${label}`);
    assert(status.organization && status.role, `Missing current organization on ${label}`);
    assert(isIsoDate(status.as_of), `Invalid current status date on ${label}`);
    assert(allowedSourceLayerConfidence.has(status.confidence), `Invalid status confidence on ${label}`);
    assert(status.source_label && /^https?:\/\//.test(status.source_url), `Invalid status source on ${label}`);
  }

  const viewIds = new Set();
  for (const view of dossier.roster_views) {
    assert(view.id && !viewIds.has(view.id), `Duplicate dossier view: ${dossier.id}/${view.id}`);
    viewIds.add(view.id);
    assert(Array.isArray(view.members), `Missing dossier members: ${dossier.id}/${view.id}`);
    const refs = new Set();
    for (const member of view.members) {
      assert(people.has(member.person_id), `Unknown person ref: ${dossier.id}/${view.id}/${member.person_id}`);
      assert(!refs.has(member.person_id), `Duplicate person ref: ${dossier.id}/${view.id}/${member.person_id}`);
      refs.add(member.person_id);
      assert(allowedDossierRelationships.has(member.relationship), `Invalid member relationship: ${dossier.id}/${view.id}`);
      assert(["verified", "needs-review"].includes(member.verification_status), `Invalid member verification: ${dossier.id}/${view.id}`);
    }
    const count = view.counting;
    assert(count && (
      Number.isInteger(count.reported_count) && count.reported_count >= 0 ||
      count.reported_count === null && count.count_basis === "unknown" && count.completeness === "partial"
    ), `Missing counting model: ${dossier.id}/${view.id}`);
    assert(count.listed_count === view.members.length, `Listed count mismatch: ${dossier.id}/${view.id}`);
    assert(count.unique_people_count === refs.size, `Unique count mismatch: ${dossier.id}/${view.id}`);
    assert(count.verified_people_count === view.members.filter((member) => member.verification_status === "verified").length, `Verified count mismatch: ${dossier.id}/${view.id}`);
    assert(count.needs_review_count === view.members.filter((member) => member.verification_status === "needs-review").length, `Review count mismatch: ${dossier.id}/${view.id}`);
    assert(["complete", "partial"].includes(count.completeness), `Invalid completeness: ${dossier.id}/${view.id}`);
  }

  if (dossier.external_player_profiles !== undefined) {
    assert(
      Array.isArray(dossier.external_player_profiles),
      `Invalid external player profiles: ${dossier.id}`
    );
    const profileIds = new Set();
    const profilePeople = new Set();
    const profileNames = new Set();
    for (const profile of dossier.external_player_profiles) {
      const label = `${dossier.id}/external-profile/${profile.id}`;
      assert(profile.id && !profileIds.has(profile.id), `Duplicate external profile id: ${label}`);
      profileIds.add(profile.id);
      assert(people.has(profile.person_id), `Unknown external profile person: ${label}`);
      assert(!profilePeople.has(profile.person_id), `Duplicate external profile person: ${label}`);
      profilePeople.add(profile.person_id);
      const normalizedProfileName = normalizeIdentityName(profile.display_name);
      assert(normalizedProfileName && !profileNames.has(normalizedProfileName), `Duplicate external profile name: ${label}`);
      profileNames.add(normalizedProfileName);
      assert(Array.isArray(profile.aliases) && profile.aliases.length > 0, `Missing aliases: ${label}`);
      assert(typeof profile.squad === "string" && profile.squad.length > 0, `Missing squad: ${label}`);
      assert(
        profile.birth_year === null || /^\d{4}$/.test(profile.birth_year),
        `Invalid external profile birth_year: ${label}`
      );
      assert(
        profile.position === null || (typeof profile.position === "string" && profile.position.length > 0),
        `Invalid external profile position: ${label}`
      );
      assert(
        typeof profile.representative_experience === "string" && profile.representative_experience.length > 0,
        `Missing external profile experience: ${label}`
      );
      assert(
        profile.source_url === `https://www.xiaojiangfc.com/players/${profile.id}/`,
        `Invalid external profile URL: ${label}`
      );
      assert(isIsoDate(profile.checked_at), `Invalid external profile checked_at: ${label}`);
      assert(profile.verification_status === "needs-review", `Invalid external profile verification: ${label}`);
      assert(
        typeof profile.verification_note === "string" && profile.verification_note.length > 0,
        `Missing external profile boundary: ${label}`
      );
      assert(
        ["existing", "added"].includes(profile.dossier_person_status),
        `Invalid dossier person status: ${label}`
      );
      assert(Array.isArray(profile.conflicts), `Invalid external profile conflicts: ${label}`);
      if (profile.milestone !== undefined) {
        assert(
          typeof profile.milestone?.zh === "string" &&
            profile.milestone.zh.length > 0 &&
            typeof profile.milestone?.en === "string" &&
            profile.milestone.en.length > 0,
          `Invalid external profile milestone: ${label}`
        );
      }
      if (profile.player_id !== undefined) {
        assert(playerIds.has(profile.player_id), `Unknown external profile player: ${label}`);
        assert(
          people.get(profile.person_id).player_id === profile.player_id,
          `External profile player link mismatch: ${label}`
        );
      }
    }
  }

  assert(dossier.headline_stats.tracked_players === dossier.people.length, `Tracked people mismatch: ${dossier.id}`);
  assert(dossier.headline_stats.tracked_generations === dossier.roster_views.length, `Tracked views mismatch: ${dossier.id}`);
  for (const [viewId, expected] of Object.entries({
    "2014-suzhou-selection-16": 16,
    "2015-announced-squad-25": 25,
    "2016-manuel-cup-12": 12,
    "departure-list-2004": 27
  })) {
    const view = dossier.roster_views.find((item) => item.id === viewId);
    if (view) assert(view.counting.reported_count === expected && view.members.length === expected, `Roster contract failed: ${dossier.id}/${viewId}`);
  }
  if (dossier.id === "500-star-portugal") {
    const launch = dossier.roster_views.find((view) => view.id === "official-launch-roster-24");
    assert(launch?.members.length === 24 && launch.counting.reported_count === 24, "Missing complete 500 Star launch roster");
    const metrics = dossier.program_metrics.map((item) => `${item.local_name ?? item.name} ${item.note ?? ""}`).join(" ");
    assert(/24/.test(metrics) && /41/.test(metrics), "Missing 500 Star 24/41 count contracts");
  }
  if (dossier.id === "wanda-spain-plan") {
    const cohorts = dossier.roster_views.filter((view) => /^wanda-spain-cohort-/.test(view.id));
    assert(cohorts.length === 7, "Expected seven explicit Wanda Spain cohorts");
    const counts = [30, 30, 30, 30, 30, 20, null];
    const bases = [
      "approximate-program-count", "approximate-program-count", "approximate-program-count",
      "approximate-program-count", "conditional-selection-quota", "announced-selection", "unknown"
    ];
    for (const [index, view] of cohorts.entries()) {
      assert(view.cohort === index + 1 && view.year === 2012 + index, `Invalid Wanda cohort year: ${view.id}`);
      assert(view.counting.reported_count === counts[index], `Invalid Wanda cohort count: ${view.id}`);
      assert(view.counting.count_basis === bases[index], `Invalid Wanda cohort count scope: ${view.id}`);
    }
    const metricIds = new Set();
    for (const metric of dossier.program_metrics) {
      assert(metric.id && !metricIds.has(metric.id), `Invalid Wanda metric id: ${metric.id}`);
      metricIds.add(metric.id);
      assert(metric.metric_type && metric.time_scope && metric.note, `Missing Wanda metric scope: ${metric.id}`);
      assert(Number.isInteger(metric.value) && metric.value >= 0, `Invalid Wanda metric value: ${metric.id}`);
      assert(["verified", "provisional"].includes(metric.verification_status), `Invalid Wanda metric status: ${metric.id}`);
      assert(isIsoDate(metric.as_of) && isIsoDate(metric.source_published_at) && isIsoDate(metric.source_checked_at), `Invalid Wanda metric dates: ${metric.id}`);
      assert(/^https?:\/\//.test(metric.source_url), `Invalid Wanda metric source: ${metric.id}`);
      for (const personId of [...(metric.person_ids ?? []), ...(metric.person_id ? [metric.person_id] : [])]) {
        assert(people.has(personId), `Unknown Wanda metric person: ${metric.id}/${personId}`);
      }
    }
    const registration = dossier.program_metrics.find((metric) => metric.id === "domestic-registration-2025-start");
    assert(registration?.metric_type === "league-registration-people", "Missing Wanda registration scope");
    assert(Object.values(registration.breakdown).reduce((sum, value) => sum + value, 0) === registration.value, "Wanda registration breakdown mismatch");
  }
  if (dossier.id === "donglu-football-boys") {
    assert(!dossier.people.some((person) => /Chinese Football Boys|Primary School|Dream Team/.test(person.local_name)), "2034 Cup team result leaked into people");
    const editions = dossier.tournament_editions;
    assert(Array.isArray(editions) && editions.length === 6, "Expected six structured 2034 Cup editions");
    assert(
      editions.map((edition) => edition.edition).join(",") === "1,2,3,4,5,6",
      "2034 Cup editions must be unique and continuous"
    );
    assert(new Set(editions.map((edition) => edition.id)).size === 6, "Duplicate 2034 Cup edition id");
    for (const edition of editions) {
      const label = `2034 Cup edition ${edition.edition}`;
      assert(edition.year === 2020 + edition.edition, `Invalid year on ${label}`);
      assert(isIsoDate(edition.as_of) && isIsoDate(edition.date_start) && isIsoDate(edition.date_end), `Invalid date on ${label}`);
      assert(["completed", "ongoing"].includes(edition.status), `Invalid status on ${label}`);
      assert(["high", "mixed"].includes(edition.confidence), `Invalid confidence on ${label}`);
      assert(edition.qualifying && /^https?:\/\//.test(edition.qualifying.source_url), `Invalid qualifying source on ${label}`);
      assert(edition.finals && Number.isInteger(edition.finals.teams) && edition.finals.teams > 0, `Invalid finals scale on ${label}`);
      assert(Array.isArray(edition.finals.venues) && edition.finals.venues.length > 0, `Missing venues on ${label}`);
      assert(/^https?:\/\//.test(edition.finals.source_url), `Invalid finals source on ${label}`);
      assert(Array.isArray(edition.sources) && edition.sources.length > 0, `Missing edition sources on ${label}`);
      assert(edition.sources.every((source) => source.title && /^https?:\/\//.test(source.url)), `Invalid edition source on ${label}`);
      assert(edition.organization && /^https?:\/\//.test(edition.organization.source_url), `Invalid organization source on ${label}`);
      assert(["complete", "partial", "unavailable"].includes(edition.coverage?.status), `Invalid coverage on ${label}`);
      assert(edition.coverage.note, `Missing coverage note on ${label}`);
      assert(edition.podium && /^https?:\/\//.test(edition.podium.source_url), `Invalid podium on ${label}`);
      for (const field of ["champion", "runner_up", "third_place", "fourth_place", "final_score"]) {
        assert(edition.podium[field] === edition.finals[field], `Podium/finals mismatch for ${field} on ${label}`);
      }
      for (const award of edition.awards) {
        assert(award.type && award.recipient && ["high", "medium", "low"].includes(award.confidence), `Invalid award on ${label}`);
        assert(award.award_key, `Missing award key on ${label}`);
        assert(/^https?:\/\//.test(award.source_url), `Invalid award source on ${label}`);
      }
      assert(["complete", "partial", "unavailable"].includes(edition.award_coverage?.status), `Invalid award coverage on ${label}`);
      assert(edition.award_coverage.note, `Missing award coverage note on ${label}`);
      const scorerTable = edition.scorer_table;
      assert(scorerTable && ["complete", "partial", "unavailable"].includes(scorerTable.status), `Invalid scorer coverage on ${label}`);
      assert(isIsoDate(scorerTable.as_of) && scorerTable.scope && scorerTable.coverage_note, `Invalid scorer metadata on ${label}`);
      assert(Array.isArray(scorerTable.rows), `Missing scorer rows on ${label}`);
      if (scorerTable.status === "unavailable") assert(scorerTable.rows.length === 0, `Unavailable scorer table has rows on ${label}`);
      for (const row of scorerTable.rows) {
        assert(Number.isInteger(row.rank) && row.rank > 0, `Invalid scorer rank on ${label}`);
        assert(row.player && row.team && typeof row.shared_rank === "boolean", `Invalid scorer identity on ${label}`);
        assert(row.goals === null || (Number.isInteger(row.goals) && row.goals > 0), `Unknown scorer goals must be null on ${label}`);
        assert(["verified", "award-only", "conflicted", "provisional"].includes(row.evidence_status), `Invalid scorer evidence on ${label}`);
        assert(/^https?:\/\//.test(row.source_url), `Invalid scorer source on ${label}`);
      }
      for (const record of [...edition.audience, ...edition.international_participation, ...edition.community_impact]) {
        assert(/^https?:\/\//.test(record.source_url), `Invalid surrounding-information source on ${label}`);
      }
      if (edition.status === "completed") {
        assert(edition.finals.champion && edition.finals.runner_up && edition.finals.third_place, `Missing completed podium on ${label}`);
      } else {
        assert(
          ["champion", "runner_up", "third_place", "fourth_place", "final_score"].every((field) => edition.finals[field] === null),
          `Ongoing edition contains final results on ${label}`
        );
      }
    }
    assert(editions.every((edition) => edition.status === "completed"), "All six 2034 Cup editions must be completed");
    assert(editions[5].as_of === "2026-08-01", "Sixth 2034 Cup final snapshot boundary changed");
    const profiles = dossier.external_player_profiles ?? [];
    assert(profiles.length === 86, "Expected 86 xiaojiangfc player profiles");
    assert(dossier.people.length === 125, "Expected 125 tracked Donglu dossier people");
    assert(
      profiles.filter((profile) => profile.dossier_person_status === "existing").length === 47,
      "Expected 47 reused Donglu dossier people"
    );
    assert(
      profiles.filter((profile) => profile.dossier_person_status === "added").length === 39,
      "Expected 39 newly indexed Donglu dossier people"
    );
    assert(
      profiles.filter((profile) => profile.player_id).length === 14,
      "Expected 14 xiaojiangfc profiles linked to main players"
    );
    const zhangLintong = profiles.find((profile) => profile.id === "zhang-lintong");
    assert(
      zhangLintong?.birth_year === "2009" &&
      zhangLintong.conflicts.some((conflict) => conflict.field === "birth_year" && conflict.site_value === "2010"),
      "Missing Zhang Lintong birth-year conflict boundary"
    );
  }
  if (dossier.id === "qingdao-west-coast-academy") {
    const snapshots = dossier.season_snapshots;
    assert(Array.isArray(snapshots) && snapshots.length === 4, "Expected four Qingdao West Coast season snapshots");
    assert(snapshots.map((snapshot) => snapshot.season).join(",") === "2023,2024,2025,2026", "Qingdao season snapshots must cover 2023-2026");
    const nullableStatFields = ["appearances", "starts", "minutes", "goals", "assists", "clean_sheets"];
    for (const snapshot of snapshots) {
      const label = `Qingdao West Coast ${snapshot.season}`;
      assert(isIsoDate(snapshot.as_of) && isIsoDate(snapshot.u21_eligibility_birth_date), `Invalid snapshot dates on ${label}`);
      assert(/^https?:\/\//.test(snapshot.eligibility_source_url), `Invalid eligibility source on ${label}`);
      assert(["complete", "partial", "unavailable"].includes(snapshot.u21_team?.coverage), `Invalid U21 coverage on ${label}`);
      assert(Array.isArray(snapshot.u21_team.player_stats), `Missing U21 player stats on ${label}`);
      assert(["complete", "partial", "unavailable"].includes(snapshot.first_team_u21_usage?.coverage), `Invalid first-team U21 coverage on ${label}`);
      assert(Array.isArray(snapshot.first_team_u21_usage.rows), `Missing first-team U21 rows on ${label}`);
      assert(Array.isArray(snapshot.promotions), `Missing promotion records on ${label}`);
      for (const row of [...snapshot.u21_team.player_stats, ...snapshot.first_team_u21_usage.rows]) {
        assert(dossier.people.some((person) => person.id === row.person_id), `Unknown season person on ${label}`);
        assert(/^https?:\/\//.test(row.source_url), `Invalid season source on ${label}`);
        for (const field of nullableStatFields) {
          if (field in row) assert(row[field] === null || (Number.isInteger(row[field]) && row[field] >= 0), `Invalid ${field} on ${label}`);
        }
      }
      const usagePeople = new Set(snapshot.first_team_u21_usage.rows.map((row) => row.person_id));
      for (const promotion of snapshot.promotions) {
        assert(dossier.people.some((person) => person.id === promotion.person_id), `Unknown promotion person on ${label}`);
        assert(isIsoDate(promotion.date) && /^https?:\/\//.test(promotion.source_url), `Invalid promotion on ${label}`);
        assert(promotion.first_team_appearances === null, `Promotion fabricated as appearance on ${label}`);
        assert(!usagePeople.has(promotion.person_id), `Promotion mixed into first-team usage on ${label}`);
      }
    }
    assert(snapshots[0].u21_team.record === null, "Unknown 2023 Qingdao U21 record must remain null");
    assert(snapshots[3].as_of === "2026-07-17", "Qingdao 2026 as_of boundary changed");
  }
}

function validateYouthDevelopmentSystems(payload) {
  assert(payload?.schema_version === 1, "Unsupported youth-development-systems schema version");
  assert(isIsoDate(payload.checked_at), "Invalid youth-development-systems checked_at");
  const expectedCountries = ["China PR", "Japan", "Korea Republic", "Norway", "Denmark", "Sweden"];
  assert(Array.isArray(payload.systems) && payload.systems.length === expectedCountries.length, "Expected six youth systems");

  const systemIds = new Set();
  const competitionIds = new Set();
  for (const system of payload.systems) {
    assert(!systemIds.has(system.id), `Duplicate youth system id: ${system.id}`);
    systemIds.add(system.id);
    assert(expectedCountries.includes(system.country), `Invalid youth system country: ${system.id}`);
    validateLocalizedText(system.name, `${system.id}.name`);
    validateLocalizedText(system.summary, `${system.id}.summary`);
    assert(Array.isArray(system.registration_categories), `Invalid registration categories on ${system.id}`);
    for (const category of system.registration_categories) {
      assert(category.id && category.age_band, `Invalid registration category on ${system.id}`);
      validateLocalizedText(category.label, `${category.id}.label`);
      assert(/^https?:\/\//.test(category.source_url), `Invalid registration source on ${category.id}`);
      assert(Array.isArray(category.organization_types), `Invalid organization types on ${category.id}`);
      for (const organizationType of category.organization_types) {
        assert(allowedOrganizationTypes.has(organizationType), `Invalid organization type on ${category.id}`);
      }
    }
    assert(Array.isArray(system.competitions) && system.competitions.length > 0, `Missing competitions on ${system.id}`);
    for (const competition of system.competitions) {
      assert(!competitionIds.has(competition.id), `Duplicate youth competition id: ${competition.id}`);
      competitionIds.add(competition.id);
      assert(allowedYouthCompetitionTypes.has(competition.competition_type), `Invalid competition type on ${competition.id}`);
      validateLocalizedText(competition.name, `${competition.id}.name`);
      validateLocalizedText(competition.stable_structure, `${competition.id}.stable_structure`);
      assert(/^https?:\/\//.test(competition.source_url), `Invalid source URL on ${competition.id}`);
      assert(Array.isArray(competition.organization_types), `Invalid organization types on ${competition.id}`);
      for (const organizationType of competition.organization_types) {
        assert(allowedOrganizationTypes.has(organizationType), `Invalid organization type on ${competition.id}`);
      }
      if (competition.annual_snapshot !== undefined) {
        assert(typeof competition.annual_snapshot.season === "string", `Invalid annual snapshot on ${competition.id}`);
        validateLocalizedText(competition.annual_snapshot.note, `${competition.id}.annual_snapshot.note`);
      }
    }
    for (const source of system.source_links) {
      assert(source.label && /^https?:\/\//.test(source.url), `Invalid youth system source on ${system.id}`);
      assert(isIsoDate(source.checked_at), `Invalid youth system source date on ${system.id}`);
    }
  }

  for (const system of payload.systems) {
    for (const competition of system.competitions) {
      if (competition.parent_competition_id !== undefined) {
        assert(competitionIds.has(competition.parent_competition_id), `Unknown parent competition on ${competition.id}`);
      }
    }
  }

  return competitionIds;
}

function validateTournamentSourceVersion(source, tournamentId) {
  assert(
    typeof source === "object" && source !== null,
    `Invalid source_version entry on ${tournamentId}`
  );
  assert(
    allowedTournamentSourceVersionTypes.has(source.type),
    `Invalid source_version type "${source.type}" on ${tournamentId}`
  );
  assert(
    typeof source.label === "string" && source.label.length > 0,
    `Missing source_version label on ${tournamentId}`
  );
  if (source.url !== undefined) {
    assert(/^https?:\/\//.test(source.url), `Invalid source_version url on ${tournamentId}`);
  }
  assert(
    Array.isArray(source.fields) && source.fields.length > 0,
    `Invalid source_version fields on ${tournamentId}`
  );
  for (const field of source.fields) {
    assert(
      typeof field === "string" && field.length > 0,
      `Invalid source_version field on ${tournamentId}`
    );
  }
  if (source.note !== undefined) {
    assert(
      typeof source.note === "string" && source.note.length > 0,
      `Invalid source_version note on ${tournamentId}`
    );
  }
}

function validateCompetitionNameHistoryEntry(entry, tournamentId) {
  assert(
    typeof entry === "object" && entry !== null,
    `Invalid competition_name_history entry on ${tournamentId}`
  );
  assert(
    typeof entry.name === "string" && entry.name.length > 0,
    `Missing competition_name_history name on ${tournamentId}`
  );
  assert(
    typeof entry.note === "string" && entry.note.length > 0,
    `Missing competition_name_history note on ${tournamentId}`
  );
  if (entry.used_from !== undefined) {
    assert(
      typeof entry.used_from === "string" && entry.used_from.length > 0,
      `Invalid competition_name_history used_from on ${tournamentId}`
    );
  }
  if (entry.used_until !== undefined) {
    assert(
      typeof entry.used_until === "string" && entry.used_until.length > 0,
      `Invalid competition_name_history used_until on ${tournamentId}`
    );
  }
}

function validateTournamentArchiveVersioning(tournament) {
  if (tournament.source_version !== undefined) {
    assert(
      Array.isArray(tournament.source_version) && tournament.source_version.length > 0,
      `Invalid source_version on ${tournament.id}`
    );
    assert(
      isIsoDate(tournament.source_checked_at),
      `Invalid source_checked_at on ${tournament.id}`
    );
    assert(
      typeof tournament.source_conflict_note === "string" &&
        tournament.source_conflict_note.length > 0,
      `Missing source_conflict_note on ${tournament.id}`
    );
    for (const source of tournament.source_version) {
      validateTournamentSourceVersion(source, tournament.id);
    }
  } else if (tournament.source_checked_at !== undefined) {
    assert(
      isIsoDate(tournament.source_checked_at),
      `Invalid source_checked_at on ${tournament.id}`
    );
  }

  if (tournament.source_conflict_note !== undefined) {
    assert(
      typeof tournament.source_conflict_note === "string" &&
        tournament.source_conflict_note.length > 0,
      `Invalid source_conflict_note on ${tournament.id}`
    );
  }

  if (tournament.competition_name_history !== undefined) {
    assert(
      Array.isArray(tournament.competition_name_history) &&
        tournament.competition_name_history.length > 0,
      `Invalid competition_name_history on ${tournament.id}`
    );
    for (const entry of tournament.competition_name_history) {
      validateCompetitionNameHistoryEntry(entry, tournament.id);
    }
  }
}

function validateTournamentDateRange(tournament, label = "archive tournament") {
  const range = tournament.date_range;
  assert(range && typeof range === "object", `Missing ${label} date range: ${tournament.id}`);
  if (tournament.date_precision === "tbc") {
    assert(
      range.start === null && range.end === null,
      `TBC ${label} must use null dates: ${tournament.id}`
    );
    return;
  }
  if (tournament.date_precision === "open-ended") {
    assert(
      tournament.status === "in-progress" && isIsoDate(range.start) && range.end === null,
      `Open-ended ${label} must be in progress with a known start: ${tournament.id}`
    );
    return;
  }
  assert(
    isIsoDate(range.start) && isIsoDate(range.end),
    `Invalid ${label} date range: ${tournament.id}`
  );
}

function validateTournamentGroup(group, tournamentId, scope) {
  assert(group && typeof group === "object", `Invalid ${scope} group on ${tournamentId}`);
  assert(typeof group.name === "string" && group.name.length > 0, `Missing ${scope} group name on ${tournamentId}`);
  assert(Array.isArray(group.teams) && group.teams.length > 0, `Invalid ${scope} group teams on ${tournamentId}:${group.name}`);
  assert(
    new Set(group.teams).size === group.teams.length,
    `Duplicate team inside ${scope} group on ${tournamentId}:${group.name}`
  );
  for (const team of group.teams) {
    assert(typeof team === "string" && team.length > 0, `Invalid ${scope} team on ${tournamentId}:${group.name}`);
  }
  if (group.host !== undefined) {
    assert(typeof group.host === "string" && group.host.length > 0, `Invalid ${scope} host on ${tournamentId}:${group.name}`);
  }
}

function validateTournamentField(tournament) {
  const participants = tournament.participants;
  const draw = tournament.final_draw;
  if (participants === undefined && draw === undefined) {
    return;
  }

  assert(participants && typeof participants === "object", `Missing participants on ${tournament.id}`);
  assert(
    allowedTournamentParticipantStatuses.has(participants.status),
    `Invalid participants status on ${tournament.id}`
  );
  assert(Array.isArray(participants.teams), `Invalid participants teams on ${tournament.id}`);
  const participantNames = participants.teams.map((entry) => entry.team);
  assert(new Set(participantNames).size === participantNames.length, `Duplicate participant on ${tournament.id}`);
  for (const entry of participants.teams) {
    assert(entry && typeof entry.team === "string" && entry.team.length > 0, `Invalid participant on ${tournament.id}`);
    assert(
      allowedTournamentEntryStatuses.has(entry.entry_status),
      `Invalid participant entry_status on ${tournament.id}:${entry.team}`
    );
    if (entry.qualification_route !== undefined) {
      assert(typeof entry.qualification_route === "string" && entry.qualification_route.length > 0, `Invalid qualification route on ${tournament.id}:${entry.team}`);
    }
    if (entry.confirmed_at !== undefined) {
      assert(isIsoDate(entry.confirmed_at), `Invalid participant confirmed_at on ${tournament.id}:${entry.team}`);
    }
  }

  assert(draw && typeof draw === "object", `Missing final_draw on ${tournament.id}`);
  assert(allowedTournamentDrawStatuses.has(draw.status), `Invalid final_draw status on ${tournament.id}`);
  assert(Array.isArray(draw.groups), `Invalid final_draw groups on ${tournament.id}`);
  draw.groups.forEach((group) => validateTournamentGroup(group, tournament.id, "final draw"));
  const drawnTeams = draw.groups.flatMap((group) => group.teams);
  assert(new Set(drawnTeams).size === drawnTeams.length, `Team appears in multiple final groups on ${tournament.id}`);

  if (tournament.status === "completed") {
    assert(draw.status === "complete", `Completed tournament has incomplete draw on ${tournament.id}`);
  }
  if (draw.status === "complete") {
    assert(participants.status === "complete", `Complete draw has partial participants on ${tournament.id}`);
    assert(draw.groups.length > 0, `Complete draw has no groups on ${tournament.id}`);
    assert(
      participantNames.length === drawnTeams.length && participantNames.every((team) => drawnTeams.includes(team)),
      `Participants and final draw differ on ${tournament.id}`
    );
  }

  if (tournament.qualifiers !== undefined) {
    assert(Array.isArray(tournament.qualifiers) && tournament.qualifiers.length > 0, `Invalid qualifiers on ${tournament.id}`);
    const qualifierTeams = [];
    for (const phase of tournament.qualifiers) {
      assert(typeof phase.phase === "string" && phase.phase.length > 0, `Missing qualifier phase on ${tournament.id}`);
      assert(phase.status === "drawn", `Invalid qualifier phase status on ${tournament.id}:${phase.phase}`);
      assert(isIsoDate(phase.date_range?.start) && isIsoDate(phase.date_range?.end), `Invalid qualifier dates on ${tournament.id}:${phase.phase}`);
      assert(Array.isArray(phase.groups) && phase.groups.length > 0, `Invalid qualifier groups on ${tournament.id}:${phase.phase}`);
      for (const group of phase.groups) {
        validateTournamentGroup(group, tournament.id, `qualifier ${phase.phase}`);
        qualifierTeams.push(...group.teams);
      }
    }
    assert(new Set(qualifierTeams).size === qualifierTeams.length, `Team appears in multiple qualifier groups on ${tournament.id}`);
  }
}

function validateTournamentBroadcastPlan(tournament) {
  const plan = tournament.broadcast_plan;
  if (plan === undefined) {
    return;
  }

  assert(plan && typeof plan === "object", `Invalid broadcast_plan on ${tournament.id}`);
  assert(
    allowedTournamentBroadcastStatuses.has(plan.status),
    `Invalid broadcast_plan status on ${tournament.id}`
  );
  assert(isIsoDate(plan.checked_at), `Invalid broadcast_plan checked_at on ${tournament.id}`);
  assert(isIsoDate(plan.published_at), `Invalid broadcast_plan published_at on ${tournament.id}`);
  validateLocalizedText(plan.announcement_title, `${tournament.id} broadcast announcement title`);
  validateLocalizedText(plan.note, `${tournament.id} broadcast note`);

  const match = plan.match;
  assert(match && typeof match === "object", `Missing broadcast match on ${tournament.id}`);
  assert(isIsoDate(match.date), `Invalid broadcast match date on ${tournament.id}`);
  assert(/^([01]\d|2[0-3]):[0-5]\d$/.test(match.kickoff), `Invalid broadcast kickoff on ${tournament.id}`);
  assert(typeof match.timezone === "string" && match.timezone.length > 0, `Missing broadcast timezone on ${tournament.id}`);
  assert(
    match.date >= tournament.date_range.start && match.date <= tournament.date_range.end,
    `Broadcast match falls outside tournament dates on ${tournament.id}`
  );
  for (const field of ["home_team", "away_team", "stage", "venue"]) {
    validateLocalizedText(match[field], `${tournament.id} broadcast match ${field}`);
  }
  assert(match.home_team.en !== match.away_team.en, `Broadcast match repeats one team on ${tournament.id}`);

  assert(Array.isArray(plan.platforms), `Invalid broadcast platforms on ${tournament.id}`);
  if (plan.status === "complete") {
    assert(plan.platforms.length > 0, `Complete broadcast plan has no platforms on ${tournament.id}`);
  }
  const platformNames = new Set();
  for (const [index, platform] of plan.platforms.entries()) {
    validateLocalizedText(platform.name, `${tournament.id} broadcast platform ${index}`);
    assert(!platformNames.has(platform.name.en), `Duplicate broadcast platform on ${tournament.id}: ${platform.name.en}`);
    platformNames.add(platform.name.en);
    assert(Array.isArray(platform.channels) && platform.channels.length > 0, `Missing broadcast channels on ${tournament.id}:${platform.name.en}`);
    const channelNames = new Set();
    for (const [channelIndex, channel] of platform.channels.entries()) {
      validateLocalizedText(channel, `${tournament.id} broadcast channel ${index}:${channelIndex}`);
      assert(!channelNames.has(channel.en), `Duplicate broadcast channel on ${tournament.id}:${channel.en}`);
      channelNames.add(channel.en);
    }
  }

  assert(plan.source && typeof plan.source === "object", `Missing broadcast source on ${tournament.id}`);
  assert(/^https?:\/\//.test(plan.source.url), `Invalid broadcast source url on ${tournament.id}`);
  assert(isIsoDate(plan.source.checked_at), `Invalid broadcast source checked_at on ${tournament.id}`);
  if (plan.source.poster_url !== undefined) {
    assert(/^https?:\/\//.test(plan.source.poster_url), `Invalid broadcast poster url on ${tournament.id}`);
  }
}

function validateTournamentTicketing(tournament) {
  const ticketing = tournament.ticketing;
  if (ticketing === undefined) {
    return;
  }

  assert(ticketing && typeof ticketing === "object", `Invalid ticketing on ${tournament.id}`);
  assert(
    allowedTournamentTicketingStatuses.has(ticketing.status),
    `Invalid ticketing status on ${tournament.id}`
  );
  assert(isIsoDate(ticketing.checked_at), `Invalid ticketing checked_at on ${tournament.id}`);
  assert(/^[A-Z]{3}$/.test(ticketing.currency), `Invalid ticketing currency on ${tournament.id}`);
  assert(Array.isArray(ticketing.price_tiers), `Invalid ticketing price tiers on ${tournament.id}`);
  assert(
    ticketing.price_tiers.every((price) => Number.isInteger(price) && price >= 0),
    `Invalid ticketing price on ${tournament.id}`
  );
  assert(
    new Set(ticketing.price_tiers).size === ticketing.price_tiers.length,
    `Duplicate ticketing price tier on ${tournament.id}`
  );
  assert(
    ticketing.price_tiers.every((price, index, prices) => index === 0 || price > prices[index - 1]),
    `Unsorted ticketing price tiers on ${tournament.id}`
  );
  if (ticketing.status === "on-sale") {
    assert(ticketing.price_tiers.length > 0, `On-sale ticketing has no price tiers on ${tournament.id}`);
  }

  assert(Array.isArray(ticketing.packages), `Invalid ticket packages on ${tournament.id}`);
  const packageSizes = new Set();
  for (const offer of ticketing.packages) {
    assert(Number.isInteger(offer.people) && offer.people >= 2, `Invalid ticket package size on ${tournament.id}`);
    assert(
      Number.isInteger(offer.discount_percent) && offer.discount_percent >= 1 && offer.discount_percent <= 99,
      `Invalid ticket package discount on ${tournament.id}`
    );
    assert(!packageSizes.has(offer.people), `Duplicate ticket package size on ${tournament.id}:${offer.people}`);
    packageSizes.add(offer.people);
  }

  assert(Array.isArray(ticketing.sales_channels), `Invalid ticket sales channels on ${tournament.id}`);
  if (ticketing.status === "on-sale") {
    assert(ticketing.sales_channels.length > 0, `On-sale ticketing has no sales channels on ${tournament.id}`);
  }
  const channelNames = new Set();
  for (const [index, channel] of ticketing.sales_channels.entries()) {
    validateLocalizedText(channel, `${tournament.id} ticket sales channel ${index}`);
    assert(!channelNames.has(channel.en), `Duplicate ticket sales channel on ${tournament.id}:${channel.en}`);
    channelNames.add(channel.en);
  }
  validateLocalizedText(ticketing.loyalty_offer, `${tournament.id} ticket loyalty offer`);
  validateLocalizedText(ticketing.note, `${tournament.id} ticketing note`);
  assert(ticketing.source && typeof ticketing.source === "object", `Missing ticketing source on ${tournament.id}`);
  assert(/^https?:\/\//.test(ticketing.source.url), `Invalid ticketing source url on ${tournament.id}`);
  assert(isIsoDate(ticketing.source.checked_at), `Invalid ticketing source checked_at on ${tournament.id}`);
}

function validateWorldCup2030(tournament) {
  const expectedTeams = new Map([
    ["Morocco", { confederation: "CAF", hostingRole: "tournament-host" }],
    ["Portugal", { confederation: "UEFA", hostingRole: "tournament-host" }],
    ["Spain", { confederation: "UEFA", hostingRole: "tournament-host" }],
    ["Argentina", { confederation: "CONMEBOL", hostingRole: "centenary-celebration-host" }],
    ["Paraguay", { confederation: "CONMEBOL", hostingRole: "centenary-celebration-host" }],
    ["Uruguay", { confederation: "CONMEBOL", hostingRole: "centenary-celebration-host" }]
  ]);
  const entries = tournament.participants?.teams ?? [];
  const snapshot = tournament.qualification_snapshot;

  assert(tournament.status === "upcoming", "FIFA World Cup 2030 must remain upcoming");
  assert(tournament.date_precision === "provisional", "FIFA World Cup 2030 dates must remain provisional");
  assert(tournament.date_range?.start === "2030-06-08", "Invalid FIFA World Cup 2030 planning-window start");
  assert(tournament.date_range?.end === "2030-07-21", "Invalid FIFA World Cup 2030 planning-window end");
  assert(tournament.participants?.status === "partial", "FIFA World Cup 2030 participant list must remain partial");
  assert(entries.length === expectedTeams.size, "FIFA World Cup 2030 must retain six automatic qualifiers");

  for (const entry of entries) {
    const expected = expectedTeams.get(entry.team);
    assert(expected, `Unexpected FIFA World Cup 2030 qualifier: ${entry.team}`);
    assert(entry.entry_status === "qualified", `2030 automatic qualifier not marked qualified: ${entry.team}`);
    assert(entry.confederation === expected.confederation, `Invalid 2030 confederation on ${entry.team}`);
    assert(entry.hosting_role === expected.hostingRole, `Invalid 2030 hosting role on ${entry.team}`);
    assert(entry.qualified_at === "2024-12-11", `Invalid 2030 qualification date on ${entry.team}`);
    assert(isIsoDate(entry.source_checked_at), `Invalid 2030 source_checked_at on ${entry.team}`);
    assert(/Automatic qualification/.test(entry.qualification_route), `Missing 2030 automatic route on ${entry.team}`);
  }

  assert(snapshot?.status === "partial", "Missing FIFA World Cup 2030 partial qualification snapshot");
  assert(isIsoDate(snapshot.source_checked_at), "Invalid FIFA World Cup 2030 snapshot source_checked_at");
  assert(/^https:\/\/www\.fifa\.com\//.test(snapshot.source_url), "Invalid FIFA World Cup 2030 snapshot source");
  assert(snapshot.expected_field_size === 48, "FIFA World Cup 2030 field size must remain 48");
  assert(snapshot.qualified_count === 6, "FIFA World Cup 2030 qualified count must remain six");
  assert(snapshot.remaining_slots === 42, "FIFA World Cup 2030 remaining slot count must remain 42");
  const groupedTeams = (snapshot.groups ?? []).flatMap((group) => group.teams);
  assert(groupedTeams.length === 6, "FIFA World Cup 2030 confederation groups must cover six teams");
  assert(
    groupedTeams.every((team) => expectedTeams.has(team)) && new Set(groupedTeams).size === 6,
    "FIFA World Cup 2030 confederation groups differ from the participant snapshot"
  );
  assert(tournament.final_draw?.status === "pending", "FIFA World Cup 2030 draw must remain pending");
  assert(tournament.final_draw?.groups?.length === 0, "FIFA World Cup 2030 must not invent finals groups");
}

function validateU20ArchiveCoverage(tournaments) {
  const byId = new Map(tournaments.map((tournament) => [tournament.id, tournament]));
  assert(byId.size === tournaments.length, "Duplicate tournament archive id");

  const fifaYears = [1985, 1987, 1989, 1991, 1993, 1995, 1997, 1999, 2001, 2003, 2005, 2007, 2009, 2011, 2013, 2015, 2017, 2019, 2021, 2023, 2025];
  const afcYears = [1985, 1986, 1988, 1990, 1992, 1994, 1996, 1998, 2000, 2002, 2004, 2006, 2008, 2010, 2012, 2014, 2016, 2018, 2020, 2023, 2025];
  const editionYear = (tournament) => Number.parseInt(tournament.edition_label, 10);
  const fifaCycles = tournaments.filter(
    (tournament) => tournament.level === "u20-world-cup" && editionYear(tournament) >= 1985 && editionYear(tournament) <= 2025
  );
  const afcCycles = tournaments.filter(
    (tournament) => tournament.level === "u20" && editionYear(tournament) >= 1985 && editionYear(tournament) <= 2025
  );
  assert(fifaCycles.length === 21, `Expected exactly 21 FIFA U20 cycles, found ${fifaCycles.length}`);
  assert(afcCycles.length === 21, `Expected exactly 21 AFC U20 cycles, found ${afcCycles.length}`);

  for (const year of fifaYears) {
    assert(byId.has(`fifa-u20-world-cup-${year}`), `Missing FIFA U20 archive cycle: ${year}`);
  }
  for (const year of afcYears) {
    assert(byId.has(`afc-u20-${year}`), `Missing AFC U20 archive cycle: ${year}`);
  }
  assert(byId.get("fifa-u20-world-cup-2021")?.status === "cancelled", "FIFA U20 2021 must remain cancelled");
  assert(byId.get("afc-u20-2020")?.status === "cancelled", "AFC U20 2020 must remain cancelled");
  assert(byId.get("fifa-u20-world-cup-2027")?.status === "upcoming", "Missing FIFA U20 2027 future archive");
  assert(byId.get("afc-u20-2027")?.status === "upcoming", "Missing AFC U20 2027 future archive");

  const u20Scope = [
    ...fifaYears.map((year) => byId.get(`fifa-u20-world-cup-${year}`)),
    ...afcYears.map((year) => byId.get(`afc-u20-${year}`)),
    byId.get("fifa-u20-world-cup-2027"),
    byId.get("afc-u20-2027")
  ];
  for (const tournament of u20Scope) {
    assert(isIsoDate(tournament.source_checked_at), `Missing U20 source_checked_at on ${tournament.id}`);
    assert(
      Array.isArray(tournament.source_version) && tournament.source_version.length > 0,
      `Missing field-level U20 source_version on ${tournament.id}`
    );
    assert(tournament.participants && tournament.final_draw, `Missing U20 field data on ${tournament.id}`);
    if (tournament.status === "completed") {
      assert(tournament.champion && tournament.runner_up, `Missing U20 finalists on ${tournament.id}`);
      assert(tournament.date_precision === "exact", `Completed U20 event needs exact dates: ${tournament.id}`);
    }
    if (tournament.status === "cancelled") {
      assert(tournament.champion === null && tournament.runner_up === null, `Cancelled U20 event must not have finalists: ${tournament.id}`);
      assert(tournament.participants.status === "cancelled-snapshot", `Cancelled U20 event needs a field snapshot: ${tournament.id}`);
      assert(tournament.final_draw.status === "cancelled", `Cancelled U20 draw must be cancelled: ${tournament.id}`);
    }
    if (tournament.status === "upcoming") {
      assert(tournament.champion === null && tournament.runner_up === null, `Future U20 event must not have finalists: ${tournament.id}`);
      if (tournament.date_precision === "exact") {
        assert(
          tournament.source_version.some((source) => source.fields.includes("date_range")),
          `Announced U20 dates need a source_version entry covering date_range: ${tournament.id}`
        );
      } else {
        assert(tournament.date_precision === "tbc", `Future U20 event must keep dates pending until announced: ${tournament.id}`);
      }
      if (tournament.id !== "afc-u20-2027") {
        assert(tournament.final_draw.status === "pending", `Future U20 draw must remain pending: ${tournament.id}`);
      }
    }
  }

  const afc2027 = byId.get("afc-u20-2027");
  const afc2027QualifierTeams = afc2027.qualifiers?.flatMap((phase) =>
    phase.groups.flatMap((group) => group.teams)
  ) ?? [];
  assert(afc2027QualifierTeams.length === 44, "AFC U20 2027 must retain all 44 qualifier entrants");
  assert(
    afc2027.participants.teams.length === 16 &&
      afc2027.final_draw.status === "complete" &&
      afc2027.final_draw.groups.length === 4 &&
      afc2027.final_draw.groups.every((group) => group.teams.length === 4),
    "AFC U20 2027 must record the completed final draw and all 16 finalists"
  );
  assert(
    afc2027.participants.teams.some(({ team, entry_status }) => team === "China PR" && entry_status === "host") &&
      afc2027.china_status === "host",
    "AFC U20 2027 must keep host identity separate from qualified status"
  );
}

function validateChinaU20PlayerStatistics(tournament, players) {
  const statistics = tournament.china_player_statistics;
  const rosterBoundary = tournament.roster_boundary;
  const allowedRosterStatuses = new Set([
    "tournament-squad",
    "tournament-replacement",
    "replaced-before-match"
  ]);

  assert(statistics && typeof statistics === "object", "Missing China U20 2025 player statistics");
  assert(isIsoDate(statistics.checked_at), "Invalid China U20 2025 statistics checked_at");
  assert(statistics.scope, "Missing China U20 2025 statistics scope");
  assert(statistics.minutes_method, "Missing China U20 2025 minutes method");
  assert(
    Array.isArray(statistics.source_links) && statistics.source_links.length === 4,
    "China U20 2025 statistics must retain four official Match Summaries"
  );
  for (const source of statistics.source_links) {
    assert(source.label, "Missing China U20 2025 statistics source label");
    assert(/^https?:\/\//.test(source.url), "Invalid China U20 2025 statistics source URL");
  }

  assert(rosterBoundary && typeof rosterBoundary === "object", "Missing China U20 2025 roster boundary");
  assert(isIsoDate(rosterBoundary.checked_at), "Invalid China U20 2025 roster checked_at");
  assert(
    Array.isArray(rosterBoundary.replacement_deltas) &&
      rosterBoundary.replacement_deltas.length === 1,
    "China U20 2025 must retain the documented goalkeeper replacement"
  );

  assert(
    Array.isArray(statistics.players) && statistics.players.length === 24,
    "China U20 2025 statistics must cover 23 original registrations plus one replacement"
  );

  const playerById = new Map(players.map((player) => [player.id, player]));
  const statisticsPlayerIds = new Set();
  const computed = {
    original_final_registration_players: 0,
    updated_tournament_squad_players: 0,
    competition_tagged_players: statistics.players.length,
    players_used: 0,
    appearance_records: 0,
    starts: 0,
    player_minutes: 0,
    goals: 0
  };

  for (const row of statistics.players) {
    assert(row.player_id && row.player, "Invalid China U20 2025 player statistics row");
    assert(!statisticsPlayerIds.has(row.player_id), `Duplicate China U20 2025 statistics row: ${row.player_id}`);
    assert(
      allowedRosterStatuses.has(row.roster_status),
      `Invalid China U20 2025 roster_status on ${row.player_id}`
    );
    for (const field of ["appearances", "starts", "minutes", "goals"]) {
      assert(
        Number.isInteger(row[field]) && row[field] >= 0,
        `Invalid China U20 2025 ${field} on ${row.player_id}`
      );
    }
    assert(row.starts <= row.appearances, `China U20 2025 starts exceed appearances on ${row.player_id}`);
    if (row.note !== undefined) {
      assert(typeof row.note === "string" && row.note.length > 0, `Invalid China U20 2025 note on ${row.player_id}`);
    }

    const player = playerById.get(row.player_id);
    assert(player, `Missing China U20 2025 player record: ${row.player_id}`);
    const participation = player.tournament_participation.filter(
      (entry) => entry.competition_id === tournament.id
    );
    assert(participation.length === 1, `Invalid China U20 2025 participation count on ${row.player_id}`);
    for (const field of ["roster_status", "appearances", "minutes", "goals"]) {
      assert(
        participation[0][field] === row[field],
        `China U20 2025 ${field} does not match archive statistics on ${row.player_id}`
      );
    }

    if (row.roster_status !== "tournament-replacement") {
      computed.original_final_registration_players += 1;
    }
    if (row.roster_status !== "replaced-before-match") {
      computed.updated_tournament_squad_players += 1;
    }
    if (row.appearances > 0) {
      computed.players_used += 1;
    }
    computed.appearance_records += row.appearances;
    computed.starts += row.starts;
    computed.player_minutes += row.minutes;
    computed.goals += row.goals;
    statisticsPlayerIds.add(row.player_id);
  }

  const taggedPlayers = players.filter(
    (player) =>
      player.country === "China PR" &&
      player.tournament_participation.some((entry) => entry.competition_id === tournament.id)
  );
  assert(taggedPlayers.length === 24, "China U20 2025 must retain 24 version-aware player records");
  assert(
    taggedPlayers.every((player) => statisticsPlayerIds.has(player.id)),
    "China U20 2025 tagged player is missing from archive statistics"
  );

  assert(statistics.totals.matches === 4, "China U20 2025 statistics must cover four matches");
  for (const [field, value] of Object.entries(computed)) {
    assert(statistics.totals[field] === value, `Invalid China U20 2025 aggregate: ${field}`);
  }
  assert(
    rosterBoundary.original_final_registration_count ===
      computed.original_final_registration_players,
    "China U20 2025 original roster boundary does not match statistics"
  );
  assert(
    rosterBoundary.updated_tournament_squad_count ===
      computed.updated_tournament_squad_players,
    "China U20 2025 updated roster boundary does not match statistics"
  );
  assert(
    rosterBoundary.competition_tagged_player_count === computed.competition_tagged_players,
    "China U20 2025 tagged-player boundary does not match statistics"
  );
  const [replacement] = rosterBoundary.replacement_deltas;
  assert(
    replacement.out_player_id === "cn-yuan-jianrui-2005" &&
      replacement.in_player_id === "cn-zhang-haoran-2006" &&
      replacement.shirt_number === 22,
    "China U20 2025 goalkeeper replacement boundary changed"
  );
  assert(computed.original_final_registration_players === 23, "China U20 2025 original registration must contain 23 players");
  assert(computed.updated_tournament_squad_players === 23, "China U20 2025 updated squad must contain 23 players");
  assert(computed.players_used === 20, "China U20 2025 must retain 20 players used");
  assert(computed.appearance_records === 61, "China U20 2025 must retain 61 appearance records");
  assert(computed.starts === 44, "China U20 2025 must retain 44 starts");
  assert(computed.player_minutes === 3960, "China U20 2025 must retain 3960 player-minutes");
  assert(computed.goals === 8, "China U20 2025 must retain eight goals");
}

function validateChinaU23PlayerStatistics(tournament, players) {
  const statistics = tournament.china_player_statistics;
  assert(statistics && typeof statistics === "object", "Missing China U23 2026 player statistics");
  assert(isIsoDate(statistics.checked_at), "Invalid China U23 2026 statistics checked_at");
  assert(tournament.china_matches.length === 6, "China U23 2026 must retain six matches");
  assert(statistics.players?.length === 23, "China U23 2026 statistics must cover 23 players");

  const playerById = new Map(players.map((player) => [player.id, player]));
  const expected = new Map(
    statistics.players.map((row) => [row.player_id, {
      appearances: 0,
      starts: 0,
      substitute_appearances: 0,
      minutes: 0,
      goals: 0,
      yellow_cards: 0,
      red_cards: 0
    }])
  );
  const seenRows = new Set();
  const allowedCardTypes = new Set(["yellow", "second-yellow-red", "straight-red"]);

  for (const match of tournament.china_matches) {
    assert(match.source_tier === "official-result+trusted-event-feed", `Missing China U23 source tier: ${match.date}`);
    assert(/^https?:\/\//.test(match.official_source), `Missing China U23 official match source: ${match.date}`);
    assert(/^https?:\/\//.test(match.event_source), `Missing China U23 event source: ${match.date}`);
    const matchLength = match.stage === "Quarter-final" ? 120 : 90;
    const starters = match.china_lineup?.starters ?? [];
    const substitutes = match.china_lineup?.substitutes ?? [];
    assert(starters.length === 11, `China U23 2026 match must have 11 starters: ${match.date}`);
    assert(starters.length + substitutes.length === 23, `China U23 2026 matchday list must have 23 players: ${match.date}`);

    const matchPlayerIds = new Set();
    for (const entry of [...starters, ...substitutes]) {
      assert(playerById.has(entry.player_id), `Unknown China U23 lineup player: ${entry.player_id}`);
      assert(expected.has(entry.player_id), `China U23 lineup player missing statistics row: ${entry.player_id}`);
      assert(!matchPlayerIds.has(entry.player_id), `Duplicate China U23 matchday player: ${match.date} ${entry.player_id}`);
      matchPlayerIds.add(entry.player_id);
    }

    const substitutionByOutgoingPlayer = new Map(
      substitutes
        .filter((entry) => entry.minute !== undefined)
        .map((entry) => [entry.replaced_player_id, entry])
    );
    for (const starter of starters) {
      const row = expected.get(starter.player_id);
      const substitution = substitutionByOutgoingPlayer.get(starter.player_id);
      row.appearances += 1;
      row.starts += 1;
      row.minutes += substitution ? Number(substitution.minute) : matchLength;
    }
    for (const substitute of substitutes.filter((entry) => entry.minute !== undefined)) {
      assert(
        Number.isInteger(Number(substitute.minute)) && Number(substitute.minute) >= 0 && Number(substitute.minute) <= matchLength,
        `Invalid China U23 substitution minute: ${match.date} ${substitute.player_id}`
      );
      assert(
        starters.some((starter) => starter.player_id === substitute.replaced_player_id),
        `China U23 substitute must identify an outgoing starter: ${match.date} ${substitute.player_id}`
      );
      const row = expected.get(substitute.player_id);
      row.appearances += 1;
      row.substitute_appearances += 1;
      row.minutes += matchLength - Number(substitute.minute);
    }

    for (const contribution of match.china_contributions ?? []) {
      assert(playerById.has(contribution.player_id), `Unknown China U23 contribution player: ${contribution.player_id}`);
      if (contribution.type === "goal") {
        expected.get(contribution.player_id).goals += 1;
      }
    }
    for (const card of match.china_cards ?? []) {
      assert(allowedCardTypes.has(card.type), `Invalid China U23 card type: ${card.type}`);
      assert(playerById.has(card.player_id), `Unknown China U23 card player: ${card.player_id}`);
      const row = expected.get(card.player_id);
      if (card.type === "yellow" || card.type === "second-yellow-red") {
        row.yellow_cards += 1;
      }
      if (card.type === "second-yellow-red" || card.type === "straight-red") {
        row.red_cards += 1;
      }
    }
  }

  const computedTotals = {
    matches: tournament.china_matches.length,
    players: statistics.players.length,
    players_used: 0,
    starts: 0,
    minutes: 0,
    goals: 0,
    yellow_cards: 0,
    red_cards: 0
  };
  for (const row of statistics.players) {
    assert(!seenRows.has(row.player_id), `Duplicate China U23 statistics row: ${row.player_id}`);
    assert(playerById.has(row.player_id), `Missing China U23 player record: ${row.player_id}`);
    assert(row.roster_status === "final-squad", `Invalid China U23 roster status: ${row.player_id}`);
    for (const field of ["appearances", "starts", "substitute_appearances", "minutes", "goals", "yellow_cards", "red_cards"]) {
      assert(Number.isInteger(row[field]) && row[field] >= 0, `Invalid China U23 ${field}: ${row.player_id}`);
      assert(row[field] === expected.get(row.player_id)[field], `China U23 ${field} does not match match events: ${row.player_id}`);
    }
    assert(row.substitute_appearances === row.appearances - row.starts, `Invalid China U23 substitute appearances: ${row.player_id}`);
    if (row.appearances > 0) computedTotals.players_used += 1;
    computedTotals.starts += row.starts;
    computedTotals.minutes += row.minutes;
    computedTotals.goals += row.goals;
    computedTotals.yellow_cards += row.yellow_cards;
    computedTotals.red_cards += row.red_cards;
    seenRows.add(row.player_id);

    const participation = playerById.get(row.player_id).tournament_participation.filter(
      (entry) => entry.competition_id === tournament.id
    );
    assert(participation.length === 1, `Invalid China U23 participation count: ${row.player_id}`);
    for (const field of ["roster_status", "appearances", "starts", "substitute_appearances", "minutes", "goals", "yellow_cards", "red_cards"]) {
      assert(participation[0][field] === row[field], `China U23 generated participation mismatch: ${row.player_id} ${field}`);
    }
  }

  for (const [field, value] of Object.entries(computedTotals)) {
    assert(statistics.totals[field] === value, `Invalid China U23 aggregate: ${field}`);
  }
  assert(computedTotals.players_used === 21, "China U23 2026 must retain 21 players used");
  assert(computedTotals.starts === 66, "China U23 2026 must retain 66 starts");
  assert(computedTotals.minutes === 6270, "China U23 2026 must retain 6270 player-minutes");
  assert(computedTotals.goals === 4, "China U23 2026 must retain four match goals");
}

function validateChinaU17RosterAudit(tournament) {
  const boundary = tournament.roster_boundary;
  const audit = boundary?.unmapped_player_audit;
  assert(tournament.china_squad?.length === 23, "China U17 2026 final squad must remain 23 players");
  assert(boundary?.counts?.final_squad === 23, "China U17 2026 roster boundary must remain 23");
  assert(
    boundary.counts.latest_public_roster_mapped_players + boundary.counts.latest_public_roster_unmapped_players === 24,
    "China U17 2026 latest public roster must remain 24 players"
  );
  assert(audit?.players?.length === 3, "China U17 2026 must retain three explicit unmapped-player audits");
  const auditedNames = new Set(audit.players.map((entry) => entry.name.zh));
  for (const name of ["张君豪", "孙臣曦", "袁博涵"]) {
    assert(auditedNames.has(name), `Missing China U17 roster audit: ${name}`);
  }
  for (const entry of audit.players) {
    assert(entry.roster_status === "later-camp-callup", `Invalid China U17 audited roster status: ${entry.name.zh}`);
    assert(entry.result === "insufficient-evidence" || entry.player_id, `Unresolved China U17 roster audit: ${entry.name.zh}`);
    assert(!tournament.china_squad.some((player) => player.player_id === entry.player_id), `Audited later call-up entered China U17 final squad: ${entry.name.zh}`);
  }
}

function validateVerificationBlock(verification, label) {
  assert(typeof verification === "object" && verification !== null, `Invalid verification block on ${label}`);
  assert(
    allowedVerificationStatuses.has(verification.status),
    `Invalid verification status "${verification.status}" on ${label}`
  );
  assert(isIsoDate(verification.last_checked), `Invalid verification last_checked on ${label}`);
  assert(
    typeof verification.notes === "string" && verification.notes.length > 0,
    `Missing verification notes on ${label}`
  );

  if (verification.evidence !== undefined) {
    assert(Array.isArray(verification.evidence), `Invalid verification evidence list on ${label}`);
    for (const evidence of verification.evidence) {
      assert(evidence.field, `Missing evidence field on ${label}`);
      assert(evidence.claim, `Missing evidence claim on ${label}`);
      assert(evidence.source_label, `Missing evidence source_label on ${label}`);
      assert(/^https?:\/\//.test(evidence.source_url), `Invalid evidence source_url on ${label}`);
      assert(isIsoDate(evidence.checked_at), `Invalid evidence checked_at on ${label}`);
    }
  }
}

function validateMarketValuePoint(point, playerId, label) {
  assert(typeof point === "object" && point !== null, `Invalid market_value ${label} on ${playerId}`);
  assert(
    typeof point.eur === "number" && point.eur > 0,
    `Invalid market_value ${label}.eur on ${playerId}`
  );
  assert(
    typeof point.currency === "string" && point.currency.length > 0,
    `Missing market_value ${label}.currency on ${playerId}`
  );
  assert(
    typeof point.display === "string" && point.display.length > 0,
    `Missing market_value ${label}.display on ${playerId}`
  );
  assert(
    point.date === null || isIsoDate(point.date),
    `Invalid market_value ${label}.date on ${playerId}`
  );
}

function validateMarketValueSeries(record, playerId, label = "market_value") {
  assert(typeof record === "object" && record !== null, `Invalid ${label} on ${playerId}`);
  assert(MARKET_VALUE_STATUSES.has(record.status), `Invalid ${label} status on ${playerId}`);
  assert(isIsoDate(record.checked_at), `Invalid ${label} checked_at on ${playerId}`);
  assert(
    typeof record.source?.provider === "string" &&
      typeof record.source?.profile_url === "string",
    `Invalid ${label} source on ${playerId}`
  );
  assert(Array.isArray(record.history), `Missing ${label} history on ${playerId}`);

  let previousDate = "";
  const historyKeys = new Set();
  for (const [index, point] of record.history.entries()) {
    validateMarketValuePoint(point, playerId, `${label}.history[${index}]`);
    assert(point.date !== null, `Missing ${label} history date on ${playerId}`);
    assert(point.date >= previousDate, `Unsorted ${label} history on ${playerId}`);
    previousDate = point.date;
    const key = `${point.date}|${point.currency}|${point.eur}`;
    assert(!historyKeys.has(key), `Duplicate ${label} history point on ${playerId}: ${key}`);
    historyKeys.add(key);
  }

  assert(
    Number.isInteger(record.history_points) && record.history_points === record.history.length,
    `Invalid ${label} history_points on ${playerId}`
  );
  if (record.current !== null && record.current !== undefined) {
    validateMarketValuePoint(record.current, playerId, `${label}.current`);
  }
  if (record.peak !== null && record.peak !== undefined) {
    validateMarketValuePoint(record.peak, playerId, `${label}.peak`);
    const maximum = Math.max(0, ...record.history.map((point) => point.eur));
    assert(record.peak.eur === maximum, `Invalid ${label} peak on ${playerId}`);
  }
  if (record.last_change_date !== null && record.last_change_date !== undefined) {
    assert(isIsoDate(record.last_change_date), `Invalid ${label} last_change_date on ${playerId}`);
  }
}

function validateChinaOverseasStatus(player) {
  for (const error of getChinaOverseasStatusErrors(player)) {
    assert(false, `Invalid overseas_status on ${player.id}: ${error}`);
  }
}

function validateOverseasMarketValuePeakRanking(ranking, overseasHistory) {
  assert(typeof ranking === "object" && ranking !== null, "Missing overseas market-value peak ranking");
  assert(isIsoDate(ranking.checked_at), "Invalid overseas market-value peak ranking checked_at");
  assert(ranking.provider === "Transfermarkt", "Invalid overseas market-value peak ranking provider");
  assert(typeof ranking.scope_note === "string" && ranking.scope_note.length > 0, "Missing overseas market-value peak ranking scope note");
  assert(Array.isArray(ranking.entries) && ranking.entries.length > 0, "Missing overseas market-value peak ranking entries");

  const featuredRecordIds = new Set(
    overseasHistory.countries.flatMap((country) =>
      (country.featured_records ?? []).map((record) => record.id)
    )
  );
  const entryIds = new Set();
  let previousPeak = Number.POSITIVE_INFINITY;

  for (const entry of ranking.entries) {
    assert(entry.id && entry.name && entry.local_name && entry.country, "Invalid overseas market-value peak ranking identity");
    assert(!entryIds.has(entry.id), `Duplicate overseas market-value peak ranking id: ${entry.id}`);
    entryIds.add(entry.id);
    assert(
      featuredRecordIds.has(entry.overseas_history_record_id),
      `Unknown overseas history record on market-value peak ranking: ${entry.overseas_history_record_id}`
    );
    validateMarketValuePoint(entry.peak, entry.id, "overseas_history_peak");
    assert(Number.isInteger(entry.peak.age) && entry.peak.age > 0, `Invalid overseas history peak age on ${entry.id}`);
    assert(typeof entry.peak.club === "string" && entry.peak.club.length > 0, `Missing overseas history peak club on ${entry.id}`);
    assert(entry.peak.eur <= previousPeak, `Unsorted overseas market-value peak ranking at ${entry.id}`);
    previousPeak = entry.peak.eur;

    if (entry.retired === true) {
      assert(entry.current === undefined, `Retired overseas history entry must not include current value: ${entry.id}`);
    } else {
      validateMarketValuePoint(entry.current, entry.id, "overseas_history_current");
    }
    assert(/^\d+$/.test(entry.transfermarkt?.player_id ?? ""), `Invalid Transfermarkt player id on ${entry.id}`);
    for (const field of ["profile_url", "market_value_url", "api_url"]) {
      assert(/^https:\/\//.test(entry.transfermarkt?.[field] ?? ""), `Invalid Transfermarkt ${field} on ${entry.id}`);
    }
  }
}

function validateEuropeTopLeaguesJapanKorea(snapshot) {
  assert(snapshot?.schema_version === 1, "Invalid Europe top-leagues Japan/Korea schema version");
  assert(isIsoDate(snapshot.checked_at), "Invalid Europe top-leagues Japan/Korea checked_at");
  assert(snapshot.season === "2026-2027", "Invalid Europe top-leagues Japan/Korea season");
  assert(
    typeof snapshot.scope_note?.zh === "string" && typeof snapshot.scope_note?.en === "string",
    "Missing bilingual Europe top-leagues Japan/Korea scope note"
  );

  const leagues = snapshot.coefficient_ranking?.leagues ?? [];
  assert(leagues.length === 8, `Expected 8 UEFA coefficient leagues, found ${leagues.length}`);
  const leagueByName = new Map();
  let previousCoefficient = Number.POSITIVE_INFINITY;
  leagues.forEach((league, index) => {
    assert(league.rank === index + 1, `Invalid UEFA coefficient rank at ${league.league}`);
    assert(league.league && league.association, `Missing UEFA league identity at rank ${league.rank}`);
    assert(!leagueByName.has(league.league), `Duplicate UEFA top-eight league: ${league.league}`);
    assert(
      typeof league.coefficient === "number" && league.coefficient > 0,
      `Invalid UEFA coefficient for ${league.league}`
    );
    assert(
      league.coefficient <= previousCoefficient,
      `UEFA top-eight leagues are not coefficient-sorted at ${league.league}`
    );
    previousCoefficient = league.coefficient;
    leagueByName.set(league.league, league);
  });

  const expectedCountryCounts = new Map([
    ["Japan", 60],
    ["Korea Republic", 15]
  ]);
  const expectedLeagueCounts = new Map([
    ["Premier League", 10],
    ["Serie A", 1],
    ["LaLiga", 3],
    ["Bundesliga", 21],
    ["Ligue 1", 6],
    ["Primeira Liga", 6],
    ["Eredivisie", 5],
    ["Belgian Pro League", 23]
  ]);
  const players = snapshot.players ?? [];
  assert(players.length === 75, `Expected 75 Europe top-eight Japan/Korea players, found ${players.length}`);
  const playerIds = new Set();
  const countryCounts = new Map();
  const leagueCounts = new Map();
  for (const player of players) {
    assert(player.id && !playerIds.has(player.id), `Duplicate Europe top-eight player id: ${player.id}`);
    playerIds.add(player.id);
    assert(expectedCountryCounts.has(player.country), `Invalid Europe top-eight player country on ${player.id}`);
    assert(
      player.name?.zh && player.name?.en && player.name?.native,
      `Missing multilingual Europe top-eight player name on ${player.id}`
    );
    assert(["GK", "DEF", "MID", "FWD"].includes(player.position), `Invalid position on ${player.id}`);
    assert(player.club, `Missing current club on ${player.id}`);
    const league = leagueByName.get(player.league);
    assert(league, `Unknown Europe top-eight league on ${player.id}: ${player.league}`);
    assert(league.association === player.association, `League association mismatch on ${player.id}`);
    if (player.loan !== undefined) {
      assert(typeof player.loan === "boolean", `Invalid loan status on ${player.id}`);
    }
    if (player.market_value !== undefined) {
      assert(
        Number.isFinite(player.market_value.eur) && player.market_value.eur > 0,
        `Invalid current market value on ${player.id}`
      );
      assert(/^€/.test(player.market_value.display), `Invalid market value display on ${player.id}`);
    }
    countryCounts.set(player.country, (countryCounts.get(player.country) ?? 0) + 1);
    leagueCounts.set(player.league, (leagueCounts.get(player.league) ?? 0) + 1);
  }
  for (const [country, expectedCount] of expectedCountryCounts) {
    assert(countryCounts.get(country) === expectedCount, `Expected ${expectedCount} ${country} players`);
  }
  for (const [league, expectedCount] of expectedLeagueCounts) {
    assert(leagueCounts.get(league) === expectedCount, `Expected ${expectedCount} players in ${league}`);
  }
  assert(
    players.filter((player) => player.market_value).length === 33,
    "Expected 33 verified Europe top-eight market values"
  );
  assert(snapshot.market_value_methodology?.provider === "Transfermarkt", "Invalid market-value provider");
  assert(isIsoDate(snapshot.market_value_methodology?.checked_at), "Invalid market-value checked_at");
  assert(Array.isArray(snapshot.sources) && snapshot.sources.length >= 8, "Missing Europe top-eight sources");
  for (const source of snapshot.sources) {
    assert(source.id && source.label && /^https:\/\//.test(source.url), `Invalid Europe top-eight source: ${source.id}`);
  }
}

const OVERSEAS_INTERNAL_TEXT_PATTERN =
  /这条记录|featured record|checklist|local_name|history_year_range|后续再补|完成本轮核对|本条(?:只|仅)?保留为|历史快照/i;
function validateActiveOverseasRecords(overseasHistory, japanKoreaDataset) {
  const activeByIdentity = new Map();
  for (const country of overseasHistory.countries) {
    for (const record of country.featured_records ?? []) {
      if (record.active_abroad !== true) {
        continue;
      }
      const identity = `${country.country}::${record.local_name || record.name}`;
      assert(
        !activeByIdentity.has(identity),
        `Player has more than one active overseas record: ${activeByIdentity.get(identity)} and ${record.id}`
      );
      activeByIdentity.set(identity, record.id);
    }
  }

  const datasetPlayers = new Map(
    (japanKoreaDataset?.players ?? []).map((player) => [`${player.country}::${player.name?.zh}`, player])
  );
  for (const country of overseasHistory.countries) {
    for (const record of country.featured_records ?? []) {
      const player = datasetPlayers.get(`${country.country}::${record.local_name}`);
      if (record.active_abroad !== true || !player) {
        continue;
      }
      if (record.verification.last_checked <= japanKoreaDataset.checked_at) {
        assert(
          normalizeClubForComparison(record.club) === normalizeClubForComparison(player.club),
          `Active overseas record ${record.id} (${record.club}) conflicts with ${player.id} (${player.club}); recheck or update verification.last_checked`
        );
      }
    }
  }
}

function validateOverseasRecord(record, countryName, allowedBuckets) {
  const requiredFields = [
    "id",
    "name",
    "local_name",
    "bucket",
    "league",
    "club",
    "season",
    "status",
    "appearance_label",
    "summary"
  ];

  for (const field of requiredFields) {
    assert(record[field], `Missing overseas record field "${field}" on ${countryName}`);
  }

  assert(Array.isArray(record.notes), `Invalid overseas notes list on ${record.id}`);
  assert(
    typeof record.appearances === "number" && Number.isInteger(record.appearances),
    `Invalid overseas appearances on ${record.id}`
  );
  assert(
    typeof record.competitive_debut === "boolean",
    `Invalid overseas competitive_debut on ${record.id}`
  );
  if (record.active_abroad !== undefined) {
    assert(typeof record.active_abroad === "boolean", `Invalid active_abroad on ${record.id}`);
  }
  if (record.editorial_notes !== undefined) {
    assert(
      Array.isArray(record.editorial_notes) &&
        record.editorial_notes.every((note) => typeof note === "string" && note.length > 0),
      `Invalid editorial_notes on ${record.id}`
    );
  }
  if (record.verification !== undefined) {
    assert(isIsoDate(record.verification?.last_checked), `Invalid verification.last_checked on ${record.id}`);
    assert(
      typeof record.verification.notes === "string" && record.verification.notes.length > 0,
      `Missing verification.notes on ${record.id}`
    );
  }
  if (record.active_abroad === true) {
    assert(record.verification, `Active overseas record needs verification on ${record.id}`);
    assert(!record.club.includes(" / "), `Active overseas record must name one current club on ${record.id}`);
  }
  for (const source of record.source_links ?? []) {
    assert(source?.label && /^https?:\/\//.test(source.url), `Invalid overseas source link on ${record.id}`);
  }
  const readerText = [record.appearance_label, record.summary, record.status, ...record.notes].join("\n");
  assert(
    !OVERSEAS_INTERNAL_TEXT_PATTERN.test(readerText),
    `Reader-facing overseas text contains editorial notes on ${record.id}; move them to editorial_notes`
  );
  if (record.history_year_range !== undefined) {
    assert(
      typeof record.history_year_range === "string" && record.history_year_range.length > 0,
      `Invalid history_year_range on ${record.id}`
    );
  }
  assert(allowedBuckets.has(record.bucket), `Unknown overseas bucket on ${record.id}`);
}

function validateChinaNaturalizedPlayers(collection, featuredRecords) {
  assert(collection && typeof collection === "object", "Missing China naturalized-player collection");
  assert(isIsoDate(collection.checked_at), "Invalid China naturalized-player checked_at");
  assert(collection.scope?.zh && collection.scope?.en, "Missing China naturalized-player scope");
  assert(collection.boundary_note?.zh && collection.boundary_note?.en, "Missing China naturalized-player boundary note");
  assert(Array.isArray(collection.profiles), "Invalid China naturalized-player profiles");

  const expectedStatuses = new Map([
    ["ai-kesen-elkeson", "senior-capped"],
    ["alan-carvalho", "senior-capped"],
    ["luo-guofu-aloisio", "senior-capped"],
    ["fei-nanduo-fernandinho", "senior-capped"],
    ["jiang-guangtai-tyias-browning", "senior-capped"],
    ["li-ke-nico-yennaris", "senior-capped"],
    ["hou-yongyong-john-hou-saeter", "senior-squad"],
    ["serginho-sergio-antonio", "senior-capped"]
  ]);
  const allowedPaths = new Set(["heritage", "non-heritage"]);
  const allowedPhases = new Set([
    "pre-naturalization",
    "post-naturalization",
    "pre-naturalization-and-return"
  ]);
  const featuredIds = new Set((featuredRecords ?? []).map((record) => record.id));
  const profileIds = new Set();

  assert(collection.profiles.length === expectedStatuses.size, "China naturalized-player primary list must contain eight profiles");
  for (const profile of collection.profiles) {
    assert(expectedStatuses.has(profile.id), `Unexpected China naturalized-player profile: ${profile.id}`);
    assert(!profileIds.has(profile.id), `Duplicate China naturalized-player profile: ${profile.id}`);
    profileIds.add(profile.id);
    assert(profile.name && profile.china_name && profile.birth_country && profile.position, `Incomplete naturalized-player identity: ${profile.id}`);
    assert(allowedPaths.has(profile.naturalization_path), `Invalid naturalization path on ${profile.id}`);
    assert(profile.china_team_status === expectedStatuses.get(profile.id), `Invalid China team status on ${profile.id}`);
    assert(profile.summary?.zh && profile.summary?.en, `Missing localized naturalized-player summary on ${profile.id}`);
    assert(Array.isArray(profile.career_segments) && profile.career_segments.length > 0, `Missing overseas career segments on ${profile.id}`);
    for (const segment of profile.career_segments) {
      assert(segment.period && segment.country, `Invalid career segment on ${profile.id}`);
      assert(allowedPhases.has(segment.phase), `Invalid career phase on ${profile.id}`);
      assert(Array.isArray(segment.clubs) && segment.clubs.length > 0, `Missing career clubs on ${profile.id}`);
      assert(segment.summary?.zh && segment.summary?.en, `Missing localized career summary on ${profile.id}`);
    }
    assert(Array.isArray(profile.source_links) && profile.source_links.length >= 2, `Insufficient naturalized-player sources on ${profile.id}`);
    for (const source of profile.source_links) {
      assert(source.label && /^https:\/\//.test(source.url), `Invalid naturalized-player source on ${profile.id}`);
    }
    assert(Array.isArray(profile.related_featured_record_ids), `Invalid related featured records on ${profile.id}`);
    for (const recordId of profile.related_featured_record_ids) {
      assert(featuredIds.has(recordId), `Unknown related featured record on ${profile.id}: ${recordId}`);
    }
  }
  for (const expectedId of expectedStatuses.keys()) {
    assert(profileIds.has(expectedId), `Missing China naturalized-player profile: ${expectedId}`);
  }
}

function validateChineseHeritagePlayers(collection) {
  assert(collection && typeof collection === "object", "Missing Chinese-heritage player collection");
  assert(isIsoDate(collection.checked_at), "Invalid Chinese-heritage collection checked_at");
  assert(collection.scope_note?.zh && collection.scope_note?.en, "Missing Chinese-heritage scope note");
  assert(Array.isArray(collection.groups), "Invalid Chinese-heritage groups");
  assert(Array.isArray(collection.profiles), "Invalid Chinese-heritage profiles");

  const expectedGroups = new Map([
    ["world-cup-2026", 3],
    ["active-watch", 5],
    ["historical", 5]
  ]);
  const expectedProfileIds = new Set([
    "virgil-van-dijk", "tahith-chong", "elijah-just", "kian-fitz-jim", "dion-cools",
    "lavere-corbin-ong", "alexander-ndoumbou", "perry-ng", "brian-ching", "mark-chung",
    "tscheu-la-ling", "aron-winter", "frank-soo"
  ]);
  const allowedStatuses = new Set([
    "senior-international", "youth-international", "eligibility-watch",
    "association-locked", "wartime-unofficial"
  ]);
  const groupIds = new Set();
  for (const group of collection.groups) {
    assert(expectedGroups.has(group.id), `Unexpected Chinese-heritage group: ${group.id}`);
    assert(!groupIds.has(group.id), `Duplicate Chinese-heritage group: ${group.id}`);
    assert(group.label?.zh && group.label?.en, `Missing Chinese-heritage group label: ${group.id}`);
    groupIds.add(group.id);
  }
  assert(groupIds.size === expectedGroups.size, "Chinese-heritage group coverage is incomplete");
  assert(collection.profiles.length === expectedProfileIds.size, "Chinese-heritage list must contain 13 profiles");

  const profileIds = new Set();
  for (const profile of collection.profiles) {
    assert(expectedProfileIds.has(profile.id), `Unexpected Chinese-heritage profile: ${profile.id}`);
    assert(!profileIds.has(profile.id), `Duplicate Chinese-heritage profile: ${profile.id}`);
    profileIds.add(profile.id);
    assert(profile.name && profile.local_name, `Incomplete Chinese-heritage identity: ${profile.id}`);
    assert(groupIds.has(profile.group), `Unknown Chinese-heritage group on ${profile.id}`);
    assert(allowedStatuses.has(profile.representation_status), `Invalid representation status on ${profile.id}`);
    assert(profile.heritage_summary?.zh && profile.heritage_summary?.en, `Missing heritage summary on ${profile.id}`);
    assert(profile.football_summary?.zh && profile.football_summary?.en, `Missing football summary on ${profile.id}`);
    assert(Array.isArray(profile.source_links) && profile.source_links.length >= 2, `Insufficient Chinese-heritage sources on ${profile.id}`);
    for (const source of profile.source_links) {
      assert(source.label && /^https:\/\//.test(source.url), `Invalid Chinese-heritage source on ${profile.id}`);
    }
    if (profile.group === "world-cup-2026") {
      assert(profile.represented_team, `Missing represented team on World Cup profile ${profile.id}`);
      assert(["final-squad", "played"].includes(profile.world_cup_2026?.squad_status), `Invalid World Cup status on ${profile.id}`);
      assert(profile.world_cup_2026?.tournament_summary?.zh && profile.world_cup_2026?.tournament_summary?.en, `Missing World Cup summary on ${profile.id}`);
    } else {
      assert(profile.world_cup_2026 === undefined, `Unexpected World Cup record on ${profile.id}`);
    }
  }
  for (const [groupId, expectedCount] of expectedGroups) {
    assert(collection.profiles.filter((profile) => profile.group === groupId).length === expectedCount, `Invalid Chinese-heritage count for ${groupId}`);
  }
  const perry = collection.profiles.find((profile) => profile.id === "perry-ng");
  assert(perry.represented_team === null && perry.target_team === "Singapore" && perry.representation_status === "eligibility-watch", "Perry Ng must remain an eligibility watch");
  assert(collection.profiles.find((profile) => profile.id === "alexander-ndoumbou")?.representation_status === "association-locked", "Alexander N'Doumbou must retain association-lock boundary");
  assert(collection.profiles.find((profile) => profile.id === "frank-soo")?.representation_status === "wartime-unofficial", "Frank Soo appearances must remain wartime-unofficial");
}

function validateOverseasSupportPolicies(collection) {
  assert(collection && typeof collection === "object", "Missing overseas support-policy collection");
  assert(isIsoDate(collection.checked_at), "Invalid overseas support-policy checked_at");
  assert(collection.scope_note?.zh && collection.scope_note?.en, "Missing overseas support-policy scope note");
  assert(Array.isArray(collection.policies), "Invalid overseas support-policy list");

  const expectedPolicies = new Set([
    "china-team-youth-inspirational-plan-2026",
    "future-star-overseas-youth-grant-2026",
    "wenzhou-overseas-youth-talent-grant-2026"
  ]);
  const allowedStatuses = new Set(["first-cycle", "application-open", "recipients-noticed", "first-recipients"]);
  const allowedScopeLevels = new Set(["national", "provincial", "municipal"]);
  const policyIds = new Set();
  assert(collection.policies.length === expectedPolicies.size, "Expected three overseas support policies");

  for (const policy of collection.policies) {
    assert(expectedPolicies.has(policy.id), `Unexpected overseas support policy: ${policy.id}`);
    assert(!policyIds.has(policy.id), `Duplicate overseas support policy: ${policy.id}`);
    policyIds.add(policy.id);
    assert(policy.name?.zh && policy.name?.en && policy.period, `Incomplete overseas support-policy identity: ${policy.id}`);
    assert(allowedStatuses.has(policy.status), `Invalid overseas support-policy status on ${policy.id}`);
    assert(allowedScopeLevels.has(policy.scope_level), `Invalid overseas support-policy scope level on ${policy.id}`);
    if (policy.recipient_list) {
      const list = policy.recipient_list;
      assert(isIsoDate(list.published_at), `Invalid recipient-list publication date on ${policy.id}`);
      assert(isIsoDate(list.notice_period?.start) && isIsoDate(list.notice_period?.end), `Invalid recipient notice period on ${policy.id}`);
      assert(Array.isArray(list.entries) && list.entries.length > 0, `Empty recipient list on ${policy.id}`);
      for (const entry of list.entries) {
        assert(entry.name && Number.isInteger(entry.birth_year) && entry.club && entry.club_country, `Incomplete recipient entry on ${policy.id}`);
      }
    }
    assert(Array.isArray(policy.administrators) && policy.administrators.length > 0, `Missing overseas support-policy administrator on ${policy.id}`);
    for (const field of ["target_scope", "application_note", "boundary_note"]) {
      assert(policy[field]?.zh && policy[field]?.en, `Missing localized ${field} on ${policy.id}`);
    }
    assert(Array.isArray(policy.eligibility) && policy.eligibility.length >= 4, `Insufficient eligibility rules on ${policy.id}`);
    for (const condition of policy.eligibility) {
      assert(condition.zh && condition.en, `Invalid eligibility rule on ${policy.id}`);
    }
    assert(Array.isArray(policy.support_items) && policy.support_items.length >= 3, `Insufficient support items on ${policy.id}`);
    for (const item of policy.support_items) {
      assert(item.id && item.label?.zh && item.label?.en, `Invalid support item on ${policy.id}`);
      assert(item.amount_basis?.zh && item.amount_basis?.en, `Missing support amount basis on ${policy.id}/${item.id}`);
      const hasAmount = Number.isFinite(item.amount_cny) && item.amount_cny > 0;
      const hasRange = Number.isFinite(item.amount_cny_min) && Number.isFinite(item.amount_cny_max)
        && item.amount_cny_min > 0 && item.amount_cny_max >= item.amount_cny_min;
      assert(hasAmount || hasRange, `Invalid support amount on ${policy.id}/${item.id}`);
    }
    assert(Array.isArray(policy.source_links) && policy.source_links.length > 0, `Missing overseas support-policy sources on ${policy.id}`);
    for (const source of policy.source_links) {
      assert(source.label && /^https:\/\//.test(source.url), `Invalid overseas support-policy source on ${policy.id}`);
    }
  }

  const inspirational = collection.policies.find((policy) => policy.id === "china-team-youth-inspirational-plan-2026");
  assert(inspirational.support_items.length === 4, "Inspirational Plan must retain four support components");
  assert(inspirational.reported_upper_bound?.amount_cny === 1646000, "Inspirational Plan must label its published theoretical upper bound");
  assert(inspirational.boundary_note.zh.includes("理论上限"), "Inspirational Plan must distinguish the theoretical maximum");

  const futureStar = collection.policies.find((policy) => policy.id === "future-star-overseas-youth-grant-2026");
  assert(futureStar.application_window?.start === "2026-09-01", "Future Star must retain its application start");
  assert(futureStar.application_window?.end === "2026-09-30", "Future Star must retain its application deadline");
  assert(futureStar.application_window?.closing_time === "17:00", "Future Star must retain its application closing time");
  assert(
    JSON.stringify(futureStar.support_items.map((item) => item.amount_cny)) === JSON.stringify([450000, 350000, 250000]),
    "Future Star funding tiers changed unexpectedly"
  );
  assert(futureStar.recipient_list?.entries.length === 28, "Future Star must retain its 28-player public notice");
  assert(futureStar.recipient_list.notice_period.end === "2026-12-01", "Future Star must retain its notice end date");

  const wenzhou = collection.policies.find((policy) => policy.id === "wenzhou-overseas-youth-talent-grant-2026");
  assert(wenzhou.scope_level === "municipal", "Wenzhou grant must be labelled municipal");
  assert(
    JSON.stringify(wenzhou.support_items.map((item) => item.id)) === JSON.stringify(["category-a", "category-b", "category-c"]),
    "Wenzhou grant must retain its A/B/C categories"
  );
  assert(wenzhou.funding_note?.zh.includes("2000 万元"), "Wenzhou grant must retain its CNY 20 million fund boundary");
  const futureStarNames = new Set(futureStar.recipient_list.entries.map((entry) => entry.name));
  for (const name of ["何浩源", "蔡昀翼", "廖子恒"]) {
    assert(wenzhou.application_note.zh.includes(name) && futureStarNames.has(name), `Wenzhou first recipient ${name} must match the Future Star notice`);
  }

  assert(Array.isArray(collection.non_subsidy_boundaries) && collection.non_subsidy_boundaries.length > 0, "Missing overseas support-policy boundary notes");
  for (const boundary of collection.non_subsidy_boundaries) {
    assert(boundary.id && boundary.label?.zh && boundary.label?.en, "Invalid overseas support-policy boundary identity");
    assert(boundary.note?.zh && boundary.note?.en, `Missing overseas support-policy boundary note on ${boundary.id}`);
    assert(Array.isArray(boundary.source_links) && boundary.source_links.length > 0, `Missing overseas support-policy boundary sources on ${boundary.id}`);
  }
}

async function validatePlayerPhotos(collection, dataset) {
  assert(collection && Array.isArray(collection.photos), "Invalid player photo registry");
  if (collection.photos.length === 0) {
    return;
  }

  assert(isIsoDate(collection.checked_at), "Invalid player photo checked_at");
  const knownKeys = new Set([
    ...dataset.players.map((player) => `player:${player.id}`),
    ...(dataset.europeTopLeaguesJapanKorea?.players ?? []).map((player) => `europe:${player.id}`),
    ...(dataset.bigFiveU19Appearances?.players ?? []).map((player) => `u19:${player.id}`),
    ...(dataset.overseasHistory.countries ?? []).flatMap((country) => [
      ...(country.featured_records ?? []),
      ...(Array.isArray(country.historical_trial_records) ? country.historical_trial_records : [])
    ]).map((record) => `history:${record.id}`),
    ...(dataset.overseasHistory.countries ?? []).flatMap((country) => country.naturalized_players?.profiles ?? []).map((profile) => `naturalized:${profile.id}`),
    ...(dataset.overseasHistory.market_value_peak_ranking?.entries ?? []).map((entry) => `mvp:${entry.id}`),
    ...(dataset.overseasHistory.chinese_heritage_players?.profiles ?? []).map((profile) => `heritage:${profile.id}`),
    ...dataset.dossiers.flatMap((dossier) => dossier.people ?? []).map((person) => `dossier:${person.id}`)
  ]);
  const seenKeys = new Set();
  const seenItems = new Set();
  for (const photo of collection.photos) {
    assert(!seenItems.has(photo.wikidata), `Duplicate player photo Wikidata item ${photo.wikidata}`);
    seenItems.add(photo.wikidata);
    assert(/^(CC BY|CC BY-SA|CC0|Public domain)/.test(photo.license), `Player photo ${photo.wikidata} is not freely licensed`);
    assert(photo.author && photo.commons_url, `Player photo ${photo.wikidata} is missing attribution`);
    await fs.access(path.join(paths.root, photo.src)).catch(() => {
      throw new Error(`Player photo file is missing: ${photo.src}`);
    });
    for (const key of photo.entity_keys) {
      assert(!seenKeys.has(key), `Player photo key ${key} is assigned to more than one image`);
      assert(knownKeys.has(key), `Player photo key ${key} does not match a site record`);
      seenKeys.add(key);
    }
  }
}

function validateOverseasTrainingPrograms(collection, dossiers, overseasHistory) {
  assert(collection && typeof collection === "object", "Missing overseas training-program collection");
  assert(isIsoDate(collection.checked_at), "Invalid overseas training-program checked_at");
  assert(collection.scope_note?.zh && collection.scope_note?.en, "Missing overseas training-program scope note");
  assert(Array.isArray(collection.programs), "Invalid overseas training-program list");

  const expectedPrograms = new Set([
    "jianlibao-brazil",
    "olympic-stars-germany",
    "500-star-portugal",
    "wanda-spain-plan",
    "zhejiang-wenzhou-overseas-talent-base"
  ]);
  const allowedModels = new Set([
    "centralized-national-cohort",
    "national-team-preparation",
    "distributed-club-placement",
    "elite-academy-placement",
    "provincial-overseas-base"
  ]);
  const dossierIds = new Set(dossiers.map((dossier) => dossier.id));
  const specialListIds = new Set(
    overseasHistory.countries.flatMap((country) =>
      (country.special_lists ?? []).map((list) => list.id)
    )
  );
  const programIds = new Set();

  assert(collection.programs.length === expectedPrograms.size, "Expected five overseas training programs");
  for (const program of collection.programs) {
    assert(expectedPrograms.has(program.id), `Unexpected overseas training program: ${program.id}`);
    assert(!programIds.has(program.id), `Duplicate overseas training program: ${program.id}`);
    programIds.add(program.id);
    assert(program.name?.zh && program.name?.en && program.period, `Incomplete training-program identity: ${program.id}`);
    assert(allowedModels.has(program.model), `Invalid training-program model on ${program.id}`);
    assert(Array.isArray(program.destinations) && program.destinations.length > 0, `Missing training destination on ${program.id}`);
    assert(Array.isArray(program.organizers) && program.organizers.length > 0, `Missing training organizer on ${program.id}`);
    for (const field of ["participant_scope", "summary", "outcome", "boundary_note"]) {
      assert(program[field]?.zh && program[field]?.en, `Missing localized ${field} on ${program.id}`);
    }
    assert(Array.isArray(program.stages) && program.stages.length >= 3, `Insufficient training stages on ${program.id}`);
    for (const stage of program.stages) {
      assert(stage.period && stage.label?.zh && stage.label?.en, `Invalid training stage on ${program.id}`);
      assert(stage.detail?.zh && stage.detail?.en, `Missing training-stage detail on ${program.id}`);
    }
    assert(Array.isArray(program.source_links) && program.source_links.length >= 2, `Insufficient training-program sources on ${program.id}`);
    for (const source of program.source_links) {
      assert(source.label && /^https:\/\//.test(source.url), `Invalid training-program source on ${program.id}`);
    }
    if (program.dossier_id) {
      assert(dossierIds.has(program.dossier_id), `Unknown training-program dossier on ${program.id}`);
    }
    if (program.related_special_list_id) {
      assert(specialListIds.has(program.related_special_list_id), `Unknown training-program special list on ${program.id}`);
    }
  }
  assert(collection.programs.find((program) => program.id === "jianlibao-brazil")?.participant_scope.zh.includes("29 人"), "Jianlibao master cohort must retain the 29-person boundary");
  assert(collection.programs.find((program) => program.id === "olympic-stars-germany")?.participant_scope.zh.includes("25/27"), "Olympic Stars must retain the 25/27 reporting conflict");
  assert(collection.programs.find((program) => program.id === "500-star-portugal")?.participant_scope.zh.includes("24 人"), "500 Stars must retain its 24-person launch scope");
  assert(collection.programs.find((program) => program.id === "wanda-spain-plan")?.participant_scope.zh.includes("第六批"), "Wanda must document the sixth-cohort boundary");
  assert(collection.programs.find((program) => program.id === "zhejiang-wenzhou-overseas-talent-base")?.participant_scope.zh.includes("待核"), "Zhejiang base must flag its unverified poster targets");
}

function validatePlayerNames(player) {
  assert(typeof player.names === "object" && player.names !== null, `Missing names block on ${player.id}`);
  assert(typeof player.names.zh === "string" && player.names.zh.length > 0, `Missing names.zh on ${player.id}`);
  assert(typeof player.names.en === "string" && player.names.en.length > 0, `Missing names.en on ${player.id}`);
  assert(
    typeof player.names.native === "string" && player.names.native.length > 0,
    `Missing names.native on ${player.id}`
  );

  if (player.country === "Japan") {
    assert(typeof player.names.ja === "string", `Missing names.ja on ${player.id}`);
  }

  if (player.country === "Korea Republic") {
    assert(typeof player.names.ko === "string", `Missing names.ko on ${player.id}`);
  }
}

function hasExpectedNativeScript(country, value, languageTag) {
  const text = String(value ?? "");
  if (country === "China PR") return languageTag === "zh-Hans" && /[\u3400-\u9fff]/u.test(text);
  if (country === "Japan") return languageTag === "ja-Jpan" && /[\u3040-\u30ff\u3400-\u9fff]/u.test(text);
  if (country === "Korea Republic") return languageTag === "ko-Kore" && /[\uac00-\ud7af]/u.test(text);
  if (country === "Uzbekistan") {
    if (languageTag === "uz-Cyrl") return /[\u0400-\u04ff]/u.test(text);
    return languageTag === "uz-Latn" && /[A-Za-zʻʼ‘’]/u.test(text);
  }
  return false;
}

function validateNativeNameAudit(player, override) {
  assert(override && typeof override === "object", `Missing native-name audit on ${player.id}`);
  const verification = override.native_verification;
  assert(verification && typeof verification === "object", `Missing native_verification on ${player.id}`);
  assert(
    allowedNativeVerificationStatuses.has(verification.status),
    `Invalid native verification status on ${player.id}`
  );
  assert(isIsoDate(verification.checked_at), `Invalid native verification date on ${player.id}`);
  assert(Array.isArray(verification.sources), `Invalid native verification sources on ${player.id}`);
  assert(Array.isArray(verification.attempts), `Invalid native verification attempts on ${player.id}`);
  assert(typeof verification.notes === "string" && verification.notes.length > 0, `Missing native verification notes on ${player.id}`);

  if (verification.status === "verified") {
    assert(allowedNativeLanguageTags.has(verification.language_tag), `Invalid native language tag on ${player.id}`);
    assert(
      hasExpectedNativeScript(player.country, override.native, verification.language_tag),
      `Invalid verified native spelling on ${player.id}`
    );
    assert(verification.sources.length > 0, `Verified native name requires a source on ${player.id}`);
    for (const source of verification.sources) validateSourceLayer(source, `${player.id}.native_verification`);
    assert(
      verification.sources.every((source) => (source.fields ?? []).includes("names.native")),
      `Native-name source must declare names.native on ${player.id}`
    );
    assert(
      (player.source_layers ?? []).some((layer) =>
        verification.sources.some((source) => source.url === layer.url && source.claim === layer.claim)
      ),
      `Verified native-name source was not merged on ${player.id}`
    );
    if (player.country === "Japan") assert(override.ja === override.native, `Japanese native/ja mismatch on ${player.id}`);
    if (player.country === "Korea Republic") assert(override.ko === override.native, `Korean native/ko mismatch on ${player.id}`);
  } else {
    assert(override.native === undefined, `Unresolved native name must not set native on ${player.id}`);
    assert(verification.language_tag === null, `Unresolved native language tag must be null on ${player.id}`);
    assert(verification.sources.length === 0, `Unresolved native name must not claim sources on ${player.id}`);
    assert(verification.attempts.length > 0, `Unresolved native name requires audit attempts on ${player.id}`);
    for (const attempt of verification.attempts) {
      assert(attempt.label && /^https?:\/\//.test(attempt.url), `Invalid native audit attempt on ${player.id}`);
      assert(isIsoDate(attempt.checked_at), `Invalid native audit attempt date on ${player.id}`);
    }
    assert(player.names.native === player.names.en, `Unresolved native name must fall back to English on ${player.id}`);
  }
}

function validateBigFiveChecklist(checklist, countryName, featuredRecords) {
  assert(
    isIsoDate(checklist.checked_at),
    `Invalid big_five_appearance_checklist checked_at on ${countryName}`
  );
  assert(
    isIsoDate(checklist.source_cutoff),
    `Invalid big_five_appearance_checklist source_cutoff on ${countryName}`
  );
  assert(
    typeof checklist.source_title === "string" && checklist.source_title.length > 0,
    `Missing big_five_appearance_checklist source_title on ${countryName}`
  );
  assert(
    typeof checklist.source_url === "string" && /^https?:\/\//.test(checklist.source_url),
    `Invalid big_five_appearance_checklist source_url on ${countryName}`
  );
  assert(
    Array.isArray(checklist.entries),
    `Invalid big_five_appearance_checklist entries on ${countryName}`
  );

  const featuredRecordIds = new Set((featuredRecords ?? []).map((record) => record.id));

  for (const entry of checklist.entries) {
    assert(entry.player, `Missing checklist player name on ${countryName}`);
    if (countryName === "China PR") {
      assert(
        typeof entry.featured_record_id === "string" && featuredRecordIds.has(entry.featured_record_id),
        `Missing or unknown checklist featured_record_id on ${countryName}:${entry.player}`
      );
    } else if (entry.featured_record_id !== undefined) {
      assert(
        featuredRecordIds.has(entry.featured_record_id),
        `Unknown checklist featured_record_id on ${countryName}:${entry.player}`
      );
    }
    assert(
      Number.isInteger(entry.appearances),
      `Invalid checklist appearances on ${countryName}:${entry.player}`
    );
    assert(
      Number.isInteger(entry.goals),
      `Invalid checklist goals on ${countryName}:${entry.player}`
    );
    assert(
      Array.isArray(entry.league_breakdown) && entry.league_breakdown.length > 0,
      `Invalid checklist league_breakdown on ${countryName}:${entry.player}`
    );

    for (const leagueEntry of entry.league_breakdown) {
      assert(
        typeof leagueEntry.league === "string" && leagueEntry.league.length > 0,
        `Missing checklist league name on ${countryName}:${entry.player}`
      );
      assert(
        Number.isInteger(leagueEntry.appearances),
        `Invalid checklist league appearances on ${countryName}:${entry.player}`
      );
      assert(
        Number.isInteger(leagueEntry.goals),
        `Invalid checklist league goals on ${countryName}:${entry.player}`
      );
    }
  }
}

function validateChinaMenYouthCoaches(archive) {
  assert(typeof archive.id === "string" && archive.id.length > 0, "Missing china_men_youth_coaches id");
  assert(
    typeof archive.name === "string" && archive.name.length > 0,
    "Missing china_men_youth_coaches name"
  );
  assert(isIsoDate(archive.last_checked), "Invalid china_men_youth_coaches last_checked");
  assert(
    Array.isArray(archive.team_cycles) && archive.team_cycles.length > 0,
    "Invalid china_men_youth_coaches team_cycles"
  );
  assert(
    Array.isArray(archive.football_boys_alignment),
    "Invalid china_men_youth_coaches football_boys_alignment"
  );

  for (const cycle of archive.team_cycles) {
    assert(cycle.team_label, "Missing team_label on china_men_youth_coaches cycle");
    assert(cycle.age_line, `Missing age_line on ${cycle.team_label}`);
    assert(cycle.head_coach?.id, `Missing head coach id on ${cycle.team_label}`);
    assert(cycle.head_coach?.local_name, `Missing head coach local_name on ${cycle.team_label}`);
    assert(cycle.current_stage, `Missing current_stage on ${cycle.team_label}`);
    assert(cycle.latest_camp?.label, `Missing latest_camp label on ${cycle.team_label}`);
    assert(
      isIsoDate(cycle.latest_camp?.published_on),
      `Invalid latest_camp published_on on ${cycle.team_label}`
    );
    assert(Array.isArray(cycle.staff), `Invalid staff list on ${cycle.team_label}`);
    assert(Array.isArray(cycle.source_links) && cycle.source_links.length > 0, `Missing sources on ${cycle.team_label}`);

    for (const staffGroup of cycle.staff) {
      assert(staffGroup.role, `Missing staff role on ${cycle.team_label}`);
      assert(
        Array.isArray(staffGroup.members) && staffGroup.members.length > 0,
        `Invalid staff members on ${cycle.team_label}:${staffGroup.role}`
      );
    }

    for (const link of cycle.source_links) {
      assert(link.label, `Missing source label on ${cycle.team_label}`);
      assert(/^https?:\/\//.test(link.url), `Invalid source url on ${cycle.team_label}`);
    }
  }
}

function validateCoachRecord(record, label) {
  assert(typeof record === "object" && record !== null, `Missing coach record on ${label}`);
  for (const field of ["matches", "wins", "draws", "losses", "points"]) {
    assert(
      Number.isInteger(record[field]) && record[field] >= 0,
      `Invalid coach record ${field} on ${label}`
    );
  }
  assert(
    record.matches === record.wins + record.draws + record.losses,
    `Coach record does not add up on ${label}`
  );
  assert(record.points === record.wins * 3 + record.draws, `Coach points do not add up on ${label}`);
}

function validateChinaYouthDevelopmentCoaches(archive) {
  assert(
    archive.id === "china-youth-development-coaches",
    "Invalid china_youth_development_coaches id"
  );
  assert(
    Number.isInteger(archive.schema_version) && archive.schema_version > 0,
    "Invalid china_youth_development_coaches schema_version"
  );
  assert(
    isIsoDate(archive.last_checked),
    "Invalid china_youth_development_coaches last_checked"
  );
  assert(
    Array.isArray(archive.role_policy?.included) && Array.isArray(archive.role_policy?.excluded),
    "Invalid china_youth_development_coaches role_policy"
  );
  assert(
    Array.isArray(archive.coaches) && archive.coaches.length > 0,
    "Invalid china_youth_development_coaches coaches"
  );
  assert(Array.isArray(archive.watchlist), "Invalid china_youth_development_coaches watchlist");

  const coachIds = new Set();
  for (const coach of archive.coaches) {
    assert(coach.id, "China youth coach must include id");
    assert(!coachIds.has(coach.id), `Duplicate China youth coach id: ${coach.id}`);
    assert(
      coach.name?.zh && coach.name?.en && coach.name?.native,
      `Missing names on China youth coach ${coach.id}`
    );
    assert(coach.nationality, `Missing nationality on China youth coach ${coach.id}`);
    assert(
      coach.organization?.name && coach.organization?.short_name,
      `Missing organization on China youth coach ${coach.id}`
    );
    assert(
      allowedChinaYouthCoachOrganizationTypes.has(coach.organization.type),
      `Invalid organization type "${coach.organization.type}" on China youth coach ${coach.id}`
    );
    assert(coach.role, `Missing role on China youth coach ${coach.id}`);
    assert(
      Array.isArray(coach.age_bands) && coach.age_bands.length > 0,
      `Invalid age_bands on China youth coach ${coach.id}`
    );
    assert(
      ["year", "snapshot"].includes(coach.period?.precision),
      `Invalid period precision on China youth coach ${coach.id}`
    );
    assert(
      allowedChinaYouthCoachPeriodStatuses.has(coach.period?.status),
      `Invalid period status on China youth coach ${coach.id}`
    );
    assert(
      coach.period.start === null || /^\d{4}$/.test(coach.period.start),
      `Invalid period start on China youth coach ${coach.id}`
    );
    assert(
      coach.period.end === null || /^\d{4}$/.test(coach.period.end),
      `Invalid period end on China youth coach ${coach.id}`
    );
    assert(coach.profile_summary, `Missing profile_summary on China youth coach ${coach.id}`);
    assert(
      Array.isArray(coach.methodology_tags) && coach.methodology_tags.length > 0,
      `Invalid methodology_tags on China youth coach ${coach.id}`
    );
    assert(
      Array.isArray(coach.source_links) && coach.source_links.length > 0,
      `Missing source_links on China youth coach ${coach.id}`
    );

    for (const link of coach.source_links) {
      assert(
        allowedChinaYouthCoachSourceTypes.has(link.type),
        `Invalid source type "${link.type}" on China youth coach ${coach.id}`
      );
      assert(link.label && link.claim, `Incomplete source on China youth coach ${coach.id}`);
      assert(/^https?:\/\//.test(link.url), `Invalid source url on China youth coach ${coach.id}`);
      assert(
        isIsoDate(link.checked_at),
        `Invalid source checked_at on China youth coach ${coach.id}`
      );
    }

    if (coach.batch_assignments !== undefined) {
      assert(
        Array.isArray(coach.batch_assignments) && coach.batch_assignments.length > 0,
        `Invalid batch_assignments on China youth coach ${coach.id}`
      );
      const batches = new Set();
      for (const assignment of coach.batch_assignments) {
        assert(assignment.batch && assignment.team_label, `Missing batch label on ${coach.id}`);
        assert(!batches.has(assignment.batch), `Duplicate batch ${assignment.batch} on ${coach.id}`);
        assert(assignment.role && assignment.age_band, `Missing batch role scope on ${coach.id}`);
        assert(/^\d{4}$/.test(assignment.snapshot_year), `Invalid batch snapshot on ${coach.id}`);
        assert(
          Array.isArray(assignment.source_links) && assignment.source_links.length > 0,
          `Missing batch sources on ${coach.id}:${assignment.batch}`
        );
        for (const link of assignment.source_links) {
          assert(
            allowedChinaYouthCoachSourceTypes.has(link.type),
            `Invalid batch source type "${link.type}" on ${coach.id}`
          );
          assert(link.label && link.claim, `Incomplete batch source on ${coach.id}`);
          assert(/^https?:\/\//.test(link.url), `Invalid batch source url on ${coach.id}`);
          assert(isIsoDate(link.checked_at), `Invalid batch source date on ${coach.id}`);
        }
        assert(assignment.verification_notes, `Missing batch verification notes on ${coach.id}`);
        batches.add(assignment.batch);
      }
    }

    assert(
      allowedVerificationStatuses.has(coach.verification?.status),
      `Invalid verification status on China youth coach ${coach.id}`
    );
    assert(
      isIsoDate(coach.verification?.last_checked),
      `Invalid verification date on China youth coach ${coach.id}`
    );
    assert(coach.verification.notes, `Missing verification notes on China youth coach ${coach.id}`);
    coachIds.add(coach.id);
  }
}

function requireLocalizedText(value, label) {
  assert(value && typeof value === "object", `Missing localized text: ${label}`);
  assert(typeof value.zh === "string" && value.zh.trim(), `Missing zh text: ${label}`);
  assert(typeof value.en === "string" && value.en.trim(), `Missing en text: ${label}`);
}

function validateChina2026Milestones(archive, dataset) {
  assert(archive?.id === "china-2026-milestones", "Unexpected 2026 milestones id");
  assert(archive.year === 2026, "2026 milestones year must be 2026");
  assert(isIsoDate(archive.checked_at), "Invalid 2026 milestones checked_at");
  requireLocalizedText(archive.title, "milestones.title");
  requireLocalizedText(archive.lede, "milestones.lede");
  requireLocalizedText(archive.scope_note, "milestones.scope_note");
  assert(
    archive.poster?.src?.startsWith("./assets/xiaohongshu-china-football-2026.jpg"),
    "Unexpected 2026 milestones poster path"
  );
  requireLocalizedText(archive.poster?.alt, "milestones.poster.alt");
  assert(Array.isArray(archive.items) && archive.items.length === 4, "2026 milestones must contain four results");

  const tournamentIds = new Set(
    [...dataset.tournaments, ...dataset.tournamentArchive].map((entry) => entry.id)
  );
  const womenEditionIds = new Set(
    dataset.womenFootball?.u17_world_cup?.editions?.map((edition) => edition.id) ?? []
  );
  const expectedIds = ["u23-asian-cup", "u17-world-cup-path", "asian-games-bronze", "u17-women-world-cup-quarterfinal"];
  const actualIds = archive.items.map((item) => item.id);
  assert(
    actualIds.length === expectedIds.length && actualIds.every((id, index) => id === expectedIds[index]),
    "2026 milestone ids drifted"
  );

  const seen = new Set();
  for (const item of archive.items) {
    assert(!seen.has(item.id), `Duplicate 2026 milestone: ${item.id}`);
    seen.add(item.id);
    if (item.page_href) {
      assert(/^\.\/[a-z0-9-]+\.html$/.test(item.page_href), `Invalid milestone page link: ${item.id}`);
      requireLocalizedText(item.page_label, `milestones.${item.id}.page_label`);
      assert(
        womenEditionIds.has(item.competition_id),
        `Milestone page link must point at a women's edition: ${item.id}`
      );
    } else {
      assert(tournamentIds.has(item.competition_id), `Unknown milestone competition: ${item.id}:${item.competition_id}`);
    }
    if (item.related_competition_id) {
      assert(
        tournamentIds.has(item.related_competition_id),
        `Unknown related competition: ${item.id}:${item.related_competition_id}`
      );
    }
    assert(isIsoDate(item.date), `Invalid milestone date: ${item.id}`);
    for (const field of ["result", "metric", "interval", "title", "summary", "do_not_write"]) {
      requireLocalizedText(item[field], `milestones.${item.id}.${field}`);
    }
    assert(Array.isArray(item.sources) && item.sources.length >= 2, `Insufficient sources on ${item.id}`);
    for (const source of item.sources) {
      assert(source.label && /^https:\/\//.test(source.url), `Invalid source on ${item.id}`);
    }
  }

  assert(
    archive.items[0].summary.zh.includes("创办以来") && archive.items[0].do_not_write.zh.includes("队史最佳"),
    "U23 milestone must keep competition-best vs all-time-best boundary"
  );
  assert(
    archive.items[1].summary.zh.includes("第 7 次") && archive.items[1].do_not_write.zh.includes("世青赛"),
    "U17 milestone must keep seventh appearance and U17/U20 split"
  );
  assert(
    archive.items[2].summary.zh.includes("28 年") && archive.items[2].do_not_write.zh.includes("1994"),
    "Asian Games milestone must keep 28-year medal return and 1994 silver ceiling"
  );
  assert(
    archive.items[3].summary.zh.includes("首次八强") &&
      archive.items[3].summary.zh.includes("1 比 2") &&
      archive.items[3].do_not_write.zh.includes("1999") &&
      archive.items[3].do_not_write.zh.includes("四强"),
    "U17 women's milestone must stay a first quarter-final that ended 1-2 against Brazil"
  );
}

function validateFootballStories(archive, dataset) {
  assert(archive?.schema_version === 1, "Invalid football_stories schema_version");
  assert(isIsoDate(archive?.last_checked), "Invalid football_stories last_checked");
  assert(archive.editorial_policy?.zh && archive.editorial_policy?.en, "Missing football stories editorial policy");
  assert(Array.isArray(archive.stories) && archive.stories.length > 0, "Invalid football stories list");

  const storyIds = new Set();
  const coachIds = new Set(dataset.chinaYouthDevelopmentCoaches?.coaches.map((coach) => coach.id) ?? []);
  const dossierIds = new Set(dataset.dossiers.map((dossier) => dossier.id));
  const dossierPersonIds = new Set(dataset.dossiers.flatMap((dossier) => dossier.people?.map((person) => person.id) ?? []));
  const overseasRecordIds = new Set(
    dataset.overseasHistory.countries.flatMap((country) => country.featured_records?.map((record) => record.id) ?? [])
  );

  for (const story of archive.stories) {
    assert(story.id && !storyIds.has(story.id), `Duplicate football story id: ${story.id}`);
    storyIds.add(story.id);
  }

  for (const story of archive.stories) {
    assert(["person", "institution", "issue"].includes(story.kind), `Invalid football story kind: ${story.id}`);
    assert(story.title?.zh && story.title?.en, `Missing football story title: ${story.id}`);
    assert(story.summary?.zh && story.summary?.en, `Missing football story summary: ${story.id}`);
    assert(story.identity_note?.zh && story.identity_note?.en, `Missing identity note: ${story.id}`);
    assert(isIsoDate(story.checked_at), `Invalid football story checked_at: ${story.id}`);
    assert(Array.isArray(story.key_facts) && story.key_facts.length > 0, `Missing key facts: ${story.id}`);
    assert(Array.isArray(story.timeline) && story.timeline.length > 0, `Missing timeline: ${story.id}`);
    assert(Array.isArray(story.sections) && story.sections.length > 0, `Missing sections: ${story.id}`);
    assert(Array.isArray(story.public_disputes), `Missing public_disputes: ${story.id}`);
    assert(Array.isArray(story.source_links) && story.source_links.length > 0, `Missing sources: ${story.id}`);
    assert(Array.isArray(story.related_entities), `Missing related entities: ${story.id}`);

    const sourceUrls = new Set();
    for (const source of story.source_links) {
      assert(source.type && source.label && source.claim, `Incomplete football story source: ${story.id}`);
      assert(/^https?:\/\//.test(source.url), `Invalid football story source URL: ${story.id}`);
      assert(isIsoDate(source.checked_at), `Invalid football story source date: ${story.id}`);
      assert(!sourceUrls.has(source.url), `Duplicate football story source URL: ${story.id}`);
      sourceUrls.add(source.url);
    }

    const relatedKeys = new Set();
    for (const related of story.related_entities) {
      const key = `${related.type}:${related.id}`;
      assert(related.id && related.label && !relatedKeys.has(key), `Invalid related entity: ${story.id}:${key}`);
      relatedKeys.add(key);
      if (related.type === "coach") assert(coachIds.has(related.id), `Unknown related coach: ${key}`);
      else if (related.type === "dossier") assert(dossierIds.has(related.id), `Unknown related dossier: ${key}`);
      else if (related.type === "dossier-person") assert(dossierPersonIds.has(related.id), `Unknown related dossier person: ${key}`);
      else if (related.type === "overseas-record") assert(overseasRecordIds.has(related.id), `Unknown related overseas record: ${key}`);
      else if (related.type === "story") assert(storyIds.has(related.id), `Unknown related story: ${key}`);
      else throw new Error(`Invalid related entity type: ${key}`);
    }

    const disputeIds = new Set();
    for (const dispute of story.public_disputes) {
      assert(dispute.id && !disputeIds.has(dispute.id), `Duplicate dispute id: ${story.id}`);
      disputeIds.add(dispute.id);
      assert(isIsoDate(dispute.date), `Invalid dispute date: ${story.id}:${dispute.id}`);
      assert(dispute.topic?.zh && dispute.topic?.en, `Missing dispute topic: ${story.id}:${dispute.id}`);
      assert(dispute.claim_status && dispute.response_status, `Missing dispute status: ${story.id}:${dispute.id}`);
      assert(Array.isArray(dispute.statements) && dispute.statements.length > 0, `Missing dispute statements: ${story.id}:${dispute.id}`);
      assert(dispute.editorial_note?.zh && dispute.editorial_note?.en, `Missing dispute editorial note: ${story.id}:${dispute.id}`);
      for (const statement of dispute.statements) {
        assert(statement.speaker && statement.position, `Missing dispute attribution: ${story.id}:${dispute.id}`);
        assert(statement.paraphrase?.zh && statement.paraphrase?.en, `Missing dispute paraphrase: ${story.id}:${dispute.id}`);
        assert(/^https?:\/\//.test(statement.source_url), `Invalid dispute source: ${story.id}:${dispute.id}`);
      }
    }
  }

  for (const coach of dataset.chinaYouthDevelopmentCoaches?.coaches ?? []) {
    if (coach.story_id) assert(storyIds.has(coach.story_id), `Unknown coach story_id: ${coach.id}`);
  }
  for (const dossier of dataset.dossiers) {
    for (const person of dossier.people ?? []) {
      if (person.story_id) assert(storyIds.has(person.story_id), `Unknown dossier person story_id: ${person.id}`);
    }
  }
  for (const country of dataset.overseasHistory.countries) {
    for (const record of country.featured_records ?? []) {
      if (record.story_id) assert(storyIds.has(record.story_id), `Unknown overseas story_id: ${record.id}`);
    }
  }

  const dongbeilu = archive.stories.find((story) => story.id === "dalian-dongbeilu-primary-football");
  const sun = archive.stories.find((story) => story.id === "sun-jihai-player-to-coach");
  assert(!dongbeilu.notable_alumni.includes("孙继海"), "Sun Jihai must not be listed as a Dongbeilu alumnus");
  assert(sun.key_facts.some((fact) => fact.value?.zh === "大连实验小学"), "Sun Jihai school correction is missing");
}

function validateYouthTrainingDisputes(archive) {
  assert(archive?.schema_version === 1, "Invalid youth_training_disputes schema_version");
  assert(isIsoDate(archive?.last_checked), "Invalid youth_training_disputes last_checked");
  assert(archive.editorial_policy?.zh && archive.editorial_policy?.en, "Missing youth training disputes editorial policy");
  assert(archive.scope_note?.zh && archive.scope_note?.en, "Missing youth training disputes scope note");
  assert(Array.isArray(archive.cfa_rules) && archive.cfa_rules.length >= 2, "Invalid youth training disputes rule list");
  assert(Array.isArray(archive.cases) && archive.cases.length >= 5, "Invalid youth training disputes case list");

  const allowedStatus = new Set(["pending", "settled", "withdrawn", "judged", "contrast", "blocked", "unresolved"]);
  const allowedConfidence = new Set(["high", "medium", "low"]);
  const ruleIds = new Set();
  const caseIds = new Set();

  const validateSourceList = (sources, label) => {
    assert(Array.isArray(sources) && sources.length > 0, `Missing sources: ${label}`);
    const urls = new Set();
    for (const source of sources) {
      assert(source.label && source.type, `Incomplete source: ${label}`);
      assert(/^https?:\/\//.test(source.url), `Invalid source URL: ${label}`);
      assert(isIsoDate(source.checked_at), `Invalid source date: ${label}`);
      assert(!urls.has(source.url), `Duplicate source URL: ${label}`);
      urls.add(source.url);
    }
  };

  for (const rule of archive.cfa_rules) {
    assert(rule.id && !ruleIds.has(rule.id), `Duplicate youth training rule id: ${rule.id}`);
    ruleIds.add(rule.id);
    assert(rule.year && rule.title?.zh && rule.title?.en, `Missing youth training rule title: ${rule.id}`);
    assert(rule.summary?.zh && rule.summary?.en, `Missing youth training rule summary: ${rule.id}`);
    validateSourceList(rule.source_links, `rule:${rule.id}`);
  }

  for (const item of archive.cases) {
    assert(item.id && !caseIds.has(item.id), `Duplicate youth training case id: ${item.id}`);
    caseIds.add(item.id);
    assert(item.year_range, `Missing year_range: ${item.id}`);
    assert(allowedStatus.has(item.status), `Invalid status: ${item.id}`);
    assert(allowedConfidence.has(item.confidence), `Invalid confidence: ${item.id}`);
    for (const field of ["title", "player_age", "claimed_amount", "cfa_position", "outcome", "summary"]) {
      assert(item[field]?.zh && item[field]?.en, `Missing ${field}: ${item.id}`);
    }
    validateSourceList(item.source_links, `case:${item.id}`);
  }

  assert(ruleIds.has("cfa-2018-61"), "Missing 2018 CFA first-contract rule record");
  assert(ruleIds.has("cfa-2026-rstp"), "Missing 2026 CFA RSTP rule record");
  assert(caseIds.has("zhang-zhuoyi-haiqiu-2025"), "Missing Zhang Zhuoyi case");
  assert(caseIds.has("yang-qiandong-evergrande-2026"), "Missing Yang Qiandong case");
}

function validateBigFiveAsianCoaches(archive) {
  assert(typeof archive.id === "string" && archive.id.length > 0, "Missing big_five_asian_coaches id");
  assert(isIsoDate(archive.last_checked), "Invalid big_five_asian_coaches last_checked");
  assert(
    archive.scope_counts && typeof archive.scope_counts === "object",
    "Missing big_five_asian_coaches scope_counts"
  );
  assert(Array.isArray(archive.coaches) && archive.coaches.length > 0, "Invalid big_five_asian_coaches coaches");
  assert(Array.isArray(archive.source_links), "Invalid big_five_asian_coaches source_links");

  const coachIds = new Set();
  const scopeCounts = new Map();

  for (const link of archive.source_links) {
    assert(link.label, "Missing source label on big_five_asian_coaches");
    assert(/^https?:\/\//.test(link.url), "Invalid source url on big_five_asian_coaches");
  }

  validateCoachRecord(archive.primary_scope_record, "big_five_asian_coaches primary_scope_record");

  for (const coach of archive.coaches) {
    assert(coach.id && coach.name && coach.local_name, "Coach must include id, name, and local_name");
    assert(!coachIds.has(coach.id), `Duplicate coach id: ${coach.id}`);
    assert(coach.nationality, `Missing nationality on ${coach.id}`);
    assert(coach.association_confederation, `Missing association_confederation on ${coach.id}`);
    assert(Array.isArray(coach.counted_in) && coach.counted_in.length > 0, `Invalid counted_in on ${coach.id}`);
    assert(Array.isArray(coach.club_records) && coach.club_records.length > 0, `Invalid club_records on ${coach.id}`);
    assert(Array.isArray(coach.source_links) && coach.source_links.length > 0, `Missing sources on ${coach.id}`);
    validateCoachRecord(coach.top_flight_record, coach.id);

    for (const scope of coach.counted_in) {
      scopeCounts.set(scope, (scopeCounts.get(scope) ?? 0) + 1);
    }

    const clubRecord = {
      matches: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      points: 0
    };
    for (const stint of coach.club_records) {
      assert(stint.club && stint.league && stint.season, `Invalid club record label on ${coach.id}`);
      validateCoachRecord(stint, `${coach.id}:${stint.club}`);
      clubRecord.matches += stint.matches;
      clubRecord.wins += stint.wins;
      clubRecord.draws += stint.draws;
      clubRecord.losses += stint.losses;
      clubRecord.points += stint.points;
    }
    assert(
      JSON.stringify(clubRecord) === JSON.stringify(coach.top_flight_record),
      `Club records do not sum to top_flight_record on ${coach.id}`
    );

    for (const link of coach.source_links) {
      assert(link.label, `Missing source label on ${coach.id}`);
      assert(/^https?:\/\//.test(link.url), `Invalid source url on ${coach.id}`);
    }

    coachIds.add(coach.id);
  }

  for (const [scope, count] of Object.entries(archive.scope_counts)) {
    assert(scopeCounts.get(scope) === count, `Invalid scope count ${scope} on big_five_asian_coaches`);
  }
}

function validateAsianCoachSourceLink(link, label) {
  assert(typeof link === "object" && link !== null, `Invalid Asian coach source on ${label}`);
  assert(link.label, `Missing Asian coach source label on ${label}`);
  assert(/^https?:\/\//.test(link.url), `Invalid Asian coach source url on ${label}`);
  assert(
    allowedAsianCoachSourceTypes.has(link.type),
    `Invalid Asian coach source type "${link.type}" on ${label}`
  );
}

function validateAsianCoachRecordAudit(stint, label) {
  const audit = stint.record_audit;
  assert(typeof audit === "object" && audit !== null, `Missing record_audit on ${label}`);
  assert(
    allowedAsianCoachRecordAuditStatuses.has(audit.status),
    `Invalid record_audit status on ${label}`
  );
  assert(
    Array.isArray(audit.competitions) &&
      audit.competitions.length > 0 &&
      audit.competitions.every((competition) => typeof competition === "string" && competition),
    `Invalid record_audit competitions on ${label}`
  );
  const isAuditDate = (value) => /^\d{4}-\d{2}(?:-\d{2})?$/.test(value);
  assert(isAuditDate(audit.coverage?.from), `Invalid record_audit coverage.from on ${label}`);
  assert(
    isAuditDate(audit.coverage?.through),
    `Invalid record_audit coverage.through on ${label}`
  );
  assert(
    audit.coverage.through >= audit.coverage.from,
    `record_audit coverage ends before it starts on ${label}`
  );
  assert(
    Array.isArray(audit.fixture_sources) && audit.fixture_sources.length > 0,
    `Missing record_audit fixture sources on ${label}`
  );
  for (const link of audit.fixture_sources) {
    validateAsianCoachSourceLink(link, `${label}:record_audit`);
  }
  assert(
    audit.fixture_sources.some((link) => link.type !== "secondary-crosscheck"),
    `record_audit lacks an official fixture source on ${label}`
  );
  assert(isIsoDate(audit.last_checked), `Invalid record_audit last_checked on ${label}`);
  assert(
    audit.review_after === null || isIsoDate(audit.review_after),
    `Invalid record_audit review_after on ${label}`
  );
  assert(typeof audit.notes === "string" && audit.notes, `Missing record_audit notes on ${label}`);

  if (audit.status === "complete") {
    validateCoachRecord(stint.record, label);
  } else {
    assert(stint.record === null, `Pending record_audit must keep record null on ${label}`);
  }

  if (stint.period.end === null) {
    assert(isIsoDate(audit.review_after), `Current stint lacks record review date on ${label}`);
    const reviewIntervalDays =
      (Date.parse(audit.review_after) - Date.parse(audit.last_checked)) / (24 * 60 * 60 * 1000);
    assert(
      reviewIntervalDays > 0 && reviewIntervalDays <= 90,
      `Current stint record review exceeds 90 days on ${label}`
    );
  }
}

function validateAsianCoaches(archive) {
  assert(archive.id === "asian-coaches", "Invalid asian_coaches id");
  assert(isIsoDate(archive.last_checked), "Invalid asian_coaches last_checked");
  assert(
    archive.scope_counts && typeof archive.scope_counts === "object",
    "Missing asian_coaches scope_counts"
  );
  assert(
    archive.stint_counts_by_scope && typeof archive.stint_counts_by_scope === "object",
    "Missing asian_coaches stint_counts_by_scope"
  );
  assert(Array.isArray(archive.coaches) && archive.coaches.length > 0, "Invalid asian_coaches coaches");
  assert(Array.isArray(archive.role_policy?.included), "Invalid asian_coaches included role policy");
  assert(
    Array.isArray(archive.role_policy?.excluded_from_primary),
    "Invalid asian_coaches excluded role policy"
  );

  const coachIds = new Set();
  const scopeCounts = new Map();
  const stintCounts = new Map();
  const recordAuditCounts = new Map();

  for (const coach of archive.coaches) {
    assert(coach.id && coach.name && coach.local_name, "Asian coach must include id, name, and local_name");
    assert(!coachIds.has(coach.id), `Duplicate Asian coach id: ${coach.id}`);
    assert(coach.nationality, `Missing nationality on Asian coach ${coach.id}`);
    assert(coach.association, `Missing association on Asian coach ${coach.id}`);
    assert(coach.association_confederation, `Missing confederation on Asian coach ${coach.id}`);
    assert(
      Array.isArray(coach.counted_in) && coach.counted_in.length > 0,
      `Invalid counted_in on Asian coach ${coach.id}`
    );
    assert(Array.isArray(coach.boundary_notes), `Invalid boundary_notes on Asian coach ${coach.id}`);
    assert(Array.isArray(coach.stints) && coach.stints.length > 0, `Invalid stints on Asian coach ${coach.id}`);
    assert(Array.isArray(coach.source_links), `Invalid source_links on Asian coach ${coach.id}`);
    assert(
      allowedAsianCoachConfidence.has(coach.confidence),
      `Invalid confidence on Asian coach ${coach.id}`
    );

    for (const scope of coach.counted_in) {
      assert(
        allowedAsianCoachCountedScopes.has(scope),
        `Invalid counted scope "${scope}" on Asian coach ${coach.id}`
      );
      scopeCounts.set(scope, (scopeCounts.get(scope) ?? 0) + 1);
    }

    for (const link of coach.source_links) {
      validateAsianCoachSourceLink(link, coach.id);
    }

    for (const stint of coach.stints) {
      const stintLabel = `${coach.id}:${stint.team ?? "unknown"}`;
      assert(stint.team && stint.team_country, `Missing team on Asian coach stint ${stintLabel}`);
      assert(
        allowedAsianCoachTeamTypes.has(stint.team_type),
        `Invalid team_type "${stint.team_type}" on ${stintLabel}`
      );
      assert(
        allowedAsianCoachRoleScopes.has(stint.role_scope),
        `Invalid role_scope "${stint.role_scope}" on ${stintLabel}`
      );
      assert(
        allowedAsianCoachCompetitionScopes.has(stint.competition_scope),
        `Invalid competition_scope "${stint.competition_scope}" on ${stintLabel}`
      );
      assert(stint.competition, `Missing competition on ${stintLabel}`);
      assert(
        allowedAsianCoachRoleTypes.has(stint.role_type),
        `Invalid role_type "${stint.role_type}" on ${stintLabel}`
      );
      assert(
        allowedAsianCoachSpellTypes.has(stint.spell_type),
        `Invalid spell_type "${stint.spell_type}" on ${stintLabel}`
      );
      assert(/^\d{4}-\d{2}$/.test(stint.period?.start), `Invalid period.start on ${stintLabel}`);
      assert(
        stint.period?.end === null || /^\d{4}-\d{2}$/.test(stint.period?.end),
        `Invalid period.end on ${stintLabel}`
      );
      if (stint.period.end !== null) {
        assert(stint.period.end >= stint.period.start, `Asian coach period ends before start on ${stintLabel}`);
      }
      assert(stint.season, `Missing season on ${stintLabel}`);
      assert(typeof stint.count_in_primary === "boolean", `Invalid count_in_primary on ${stintLabel}`);
      assert(stint.record_scope, `Missing record_scope on ${stintLabel}`);
      validateAsianCoachRecordAudit(stint, stintLabel);
      assert(
        Array.isArray(stint.source_links) && stint.source_links.length > 0,
        `Missing stint sources on ${stintLabel}`
      );
      for (const link of stint.source_links) {
        validateAsianCoachSourceLink(link, stintLabel);
      }
      validateVerificationBlock(stint.verification, stintLabel);
      stintCounts.set(
        stint.competition_scope,
        (stintCounts.get(stint.competition_scope) ?? 0) + 1
      );
      recordAuditCounts.set(
        stint.record_audit.status,
        (recordAuditCounts.get(stint.record_audit.status) ?? 0) + 1
      );
    }

    coachIds.add(coach.id);
  }

  for (const [scope, count] of Object.entries(archive.scope_counts)) {
    assert(scopeCounts.get(scope) === count, `Invalid scope count ${scope} on asian_coaches`);
  }
  for (const [scope, count] of Object.entries(archive.stint_counts_by_scope)) {
    assert(
      allowedAsianCoachCompetitionScopes.has(scope),
      `Invalid stint count scope ${scope} on asian_coaches`
    );
    assert((stintCounts.get(scope) ?? 0) === count, `Invalid stint count ${scope} on asian_coaches`);
  }
  assert(
    archive.record_audit_counts && typeof archive.record_audit_counts === "object",
    "Missing asian_coaches record_audit_counts"
  );
  for (const status of allowedAsianCoachRecordAuditStatuses) {
    assert(
      archive.record_audit_counts[status] === (recordAuditCounts.get(status) ?? 0),
      `Invalid record_audit count ${status} on asian_coaches`
    );
  }

  const issue12CoachIds = [
    "kevin-muscat",
    "kim-pan-gon",
    "akira-nishino",
    "masatada-ishii",
    "amir-ghalenoei",
    "choi-kang-hee"
  ];
  for (const coachId of issue12CoachIds) {
    assert(coachIds.has(coachId), `Missing issue #12 Asian coach: ${coachId}`);
    const coach = archive.coaches.find((item) => item.id === coachId);
    assert(
      coach.stints.every((item) =>
        item.source_links.some((link) => link.type !== "secondary-crosscheck")
      ),
      `Issue #12 coach stint lacks an official source: ${coachId}`
    );
  }
}

const allowedTeamRosterRoles = new Set(["china", "asia", "group-opponent"]);
const allowedTeamRosterStatuses = new Set(["announced-21", "camp-list", "afc-base", "not-captured"]);

function isLocalizedText(value) {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof value.zh === "string" &&
    value.zh.length > 0 &&
    typeof value.en === "string" &&
    value.en.length > 0
  );
}

export function validateTeamRosters(tournament, playerIds) {
  const id = tournament.id;
  const rosters = tournament.team_rosters;
  assert(Array.isArray(rosters) && rosters.length > 0, `Invalid team_rosters on ${id}`);
  const groups = new Map((tournament.final_draw?.groups ?? []).map((group) => [group.name, group.teams]));
  const { start, end } = tournament.date_range ?? {};
  const seen = new Set();
  for (const team of rosters) {
    const label = `${id}/${team.country}`;
    assert(typeof team.country === "string" && !seen.has(team.country), `Duplicate or missing team roster country: ${label}`);
    seen.add(team.country);
    assert(allowedTeamRosterRoles.has(team.role), `Invalid team roster role on ${label}`);
    assert(allowedTeamRosterStatuses.has(team.squad_status), `Invalid team roster squad_status on ${label}`);
    const groupTeams = groups.get(team.group);
    assert(groupTeams?.includes(team.country), `Team roster group does not match the draw on ${label}`);
    if (["announced-21", "camp-list"].includes(team.squad_status)) {
      assert(isIsoDate(team.announced_at), `Announced roster needs announced_at on ${label}`);
    }
    if (team.announced_at !== undefined) {
      assert(isIsoDate(team.announced_at) && team.announced_at <= start, `Invalid announced_at on ${label}`);
    }
    if (team.head_coach !== undefined) assert(isLocalizedText(team.head_coach), `Invalid head_coach on ${label}`);
    assert(isLocalizedText(team.note), `Missing team roster note on ${label}`);
    if (team.qualification !== undefined) assert(isLocalizedText(team.qualification), `Invalid qualification on ${label}`);
    for (const fixture of team.fixtures ?? []) {
      assert(isIsoDate(fixture.date) && fixture.date >= start && fixture.date <= end, `Fixture outside the tournament on ${label}`);
      assert(groupTeams.includes(fixture.opponent), `Fixture opponent is not in ${team.group} on ${label}`);
      if (fixture.kickoff_local !== undefined) assert(/^\d{2}:\d{2}$/.test(fixture.kickoff_local), `Invalid kickoff_local on ${label}`);
      if (fixture.kickoff_beijing !== undefined) {
        assert(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(fixture.kickoff_beijing), `Invalid kickoff_beijing on ${label}`);
      }
    }
    const entries = [];
    for (const group of team.groups ?? []) {
      assert(isLocalizedText(group.label) && Array.isArray(group.entries) && group.entries.length > 0, `Invalid roster group on ${label}`);
      entries.push(...group.entries);
    }
    for (const entry of entries) {
      assert(typeof entry.player === "string" && entry.player.length > 0, `Roster entry needs a printed name on ${label}`);
      if (entry.player_id !== undefined) assert(playerIds.has(entry.player_id), `Unknown roster player ${entry.player_id} on ${label}`);
      if (entry.squad_number !== undefined) {
        assert(Number.isInteger(entry.squad_number) && entry.squad_number >= 1 && entry.squad_number <= 25, `Invalid squad_number on ${label}`);
      }
    }
    const linked = entries.map((entry) => entry.player_id).filter(Boolean);
    assert(new Set(linked).size === linked.length, `Duplicate roster player on ${label}`);
    if (team.squad_status === "announced-21") assert(entries.length <= 21, `More than 21 players on ${label}`);
    if (team.squad_status === "camp-list") assert(entries.length === 0 || entries.length >= 21, `Short camp list on ${label}`);
    if (team.squad_status === "afc-base") assert(entries.length === 23, `AFC base roster must list 23 players on ${label}`);
    if (team.squad_status === "not-captured") assert(entries.length === 0, `Uncaptured roster must not list players on ${label}`);
    assert(Array.isArray(team.sources) && team.sources.length > 0, `Missing team roster sources on ${label}`);
    for (const source of team.sources) {
      assert(typeof source.label === "string" && /^https?:\/\//.test(source.url), `Invalid team roster source on ${label}`);
    }
  }
}

function validateRegionalHistory(history, tournamentId) {
  assert(typeof history === "object" && history !== null, `Invalid regional_history on ${tournamentId}`);
  assert(Array.isArray(history.team_summaries), `Invalid regional_history team_summaries on ${tournamentId}`);
  assert(Array.isArray(history.editions), `Invalid regional_history editions on ${tournamentId}`);

  for (const summary of history.team_summaries) {
    assert(summary.country, `Missing regional_history country on ${tournamentId}`);
    assert(
      Number.isInteger(summary.appearances),
      `Invalid regional_history appearances on ${tournamentId}:${summary.country}`
    );
    assert(summary.best_finish, `Missing regional_history best_finish on ${tournamentId}:${summary.country}`);
    assert(
      Array.isArray(summary.best_years),
      `Invalid regional_history best_years on ${tournamentId}:${summary.country}`
    );
  }

  for (const edition of history.editions) {
    assert(edition.edition, `Missing regional_history edition on ${tournamentId}`);
    assert(edition.host, `Missing regional_history host on ${tournamentId}:${edition.edition}`);
    assert(edition.china_pr, `Missing regional_history China PR result on ${tournamentId}:${edition.edition}`);
    assert(edition.japan, `Missing regional_history Japan result on ${tournamentId}:${edition.edition}`);
    assert(
      edition.korea_republic,
      `Missing regional_history Korea Republic result on ${tournamentId}:${edition.edition}`
    );
  }
}

function validateHistoricalChinaPlayerStats(tournament) {
  const label = tournament.id;
  const minuteStatus = tournament.minute_status;
  assert(
    ["complete", "partial"].includes(minuteStatus?.status),
    `Invalid historical China youth minute_status on ${label}`
  );
  assert(
    Array.isArray(minuteStatus.available_fields) && Array.isArray(minuteStatus.missing_fields),
    `Missing historical China youth coverage fields on ${label}`
  );
  assert(
    typeof minuteStatus.source_scope === "string" && minuteStatus.source_scope.length > 0,
    `Missing historical China youth source_scope on ${label}`
  );
  assert(
    typeof minuteStatus.note === "string" && minuteStatus.note.length > 0,
    `Missing historical China youth minute note on ${label}`
  );
  assert(
    typeof minuteStatus.verified_totals === "object" && minuteStatus.verified_totals !== null,
    `Missing historical China verified totals on ${label}`
  );
  assert(
    Number.isInteger(minuteStatus.verified_totals.matches) &&
      minuteStatus.verified_totals.matches === (tournament.china_matches?.length ?? 0),
    `Historical China verified match total does not match China matches on ${label}`
  );

  const available = new Set(minuteStatus.available_fields);
  const missing = new Set(minuteStatus.missing_fields);
  for (const field of historicalYouthPlayerStatFields) {
    assert(
      available.has(field) !== missing.has(field),
      `Historical China youth field must be exactly available or missing on ${label}:${field}`
    );
  }
  if (minuteStatus.status === "complete") {
    assert(missing.size === 0, `Complete historical China youth stats still have missing fields on ${label}`);
  } else {
    assert(missing.size > 0, `Partial historical China youth stats must list missing fields on ${label}`);
  }

  assert(Array.isArray(tournament.china_squad) && tournament.china_squad.length > 0, `Missing China squad on ${label}`);
  for (const player of tournament.china_squad) {
    for (const field of historicalYouthPlayerStatFields) {
      assert(Object.hasOwn(player, field), `Missing ${field} on ${label}:${player.player}`);
      if (available.has(field)) {
        assert(
          Number.isInteger(player[field]) && player[field] >= 0,
          `Invalid available ${field} on ${label}:${player.player}`
        );
      } else {
        assert(player[field] === null, `Unavailable ${field} must be null on ${label}:${player.player}`);
      }
    }
    if (available.has("appearances") && available.has("starts")) {
      assert(player.starts <= player.appearances, `Starts exceed appearances on ${label}:${player.player}`);
    }
    if (available.has("appearances") && available.has("substitute_appearances")) {
      assert(
        player.substitute_appearances <= player.appearances,
        `Substitute appearances exceed appearances on ${label}:${player.player}`
      );
    }
    if (
      available.has("appearances") &&
      available.has("starts") &&
      available.has("substitute_appearances")
    ) {
      assert(
        player.starts + player.substitute_appearances === player.appearances,
        `Starts and substitute appearances do not match appearances on ${label}:${player.player}`
      );
      assert(
        player.appearances <= (tournament.china_matches?.length ?? 0),
        `Appearances exceed China match count on ${label}:${player.player}`
      );
    }
  }

  for (const field of historicalYouthPlayerStatFields) {
    if (available.has(field)) {
      assert(
        Number.isInteger(minuteStatus.verified_totals[field]) &&
          minuteStatus.verified_totals[field] >= 0,
        `Missing historical China verified ${field} total on ${label}`
      );
      assert(
        tournament.china_squad.reduce((sum, player) => sum + player[field], 0) ===
          minuteStatus.verified_totals[field],
        `Historical China player ${field} total does not reconcile on ${label}`
      );
    } else {
      assert(
        !Object.hasOwn(minuteStatus.verified_totals, field),
        `Unavailable historical China ${field} must not have a verified total on ${label}`
      );
    }
  }
  if (available.has("starts")) {
    assert(
      minuteStatus.verified_totals.starts === minuteStatus.verified_totals.matches * 11,
      `Historical China starts do not match eleven starters per match on ${label}`
    );
  }
  if (
    available.has("appearances") &&
    available.has("starts") &&
    available.has("substitute_appearances")
  ) {
    assert(
      minuteStatus.verified_totals.appearances ===
        minuteStatus.verified_totals.starts + minuteStatus.verified_totals.substitute_appearances,
      `Historical China appearance totals do not reconcile on ${label}`
    );
  }

  assert(
    tournament.china_squad.reduce((sum, player) => sum + player.goals, 0) ===
      tournament.china_goal_summary?.goals_for,
    `China squad goals do not match goals_for on ${label}`
  );
}

function validateUefaYouthLeague(topic, playerIds) {
  assert(typeof topic === "object" && topic !== null, "Missing UEFA Youth League dataset");
  assert(isIsoDate(topic.meta?.checked_at), "Invalid UEFA Youth League checked_at");
  assert(Array.isArray(topic.seasons) && topic.seasons.length === 3, "UEFA Youth League must include three seasons");
  assert(
    Array.isArray(topic.historical_season_index) && topic.historical_season_index.length === 10,
    "UEFA Youth League historical index must include 2013/14 through 2022/23"
  );
  assert(Array.isArray(topic.sources) && topic.sources.length > 0, "UEFA Youth League sources are required");

  const sourceIds = new Set();
  for (const source of topic.sources) {
    assert(source.id && !sourceIds.has(source.id), `Duplicate UEFA Youth League source id: ${source.id}`);
    assert(typeof source.label === "string" && source.label.length > 0, `Missing UEFA Youth League source label: ${source.id}`);
    assert(/^https?:\/\//.test(source.url), `Invalid UEFA Youth League source URL: ${source.id}`);
    sourceIds.add(source.id);
  }

  const validateSourceIds = (record, label) => {
    assert(Array.isArray(record.source_ids) && record.source_ids.length > 0, `Missing source_ids on ${label}`);
    for (const sourceId of record.source_ids) {
      assert(sourceIds.has(sourceId), `Unknown UEFA Youth League source id "${sourceId}" on ${label}`);
    }
  };

  assert(topic.lineage?.coverage_start_year === 2010, "UEFA Youth League lineage must start in 2010");
  assert(topic.lineage?.coverage_end_season === "2022/23", "UEFA Youth League lineage must end at 2022/23");
  assert(topic.lineage?.first_official_season === "2013/14", "UEFA Youth League first official season must be 2013/14");
  assert(topic.lineage?.boundary_note?.zh && topic.lineage?.boundary_note?.en, "Missing UEFA Youth League lineage boundary note");
  const expectedPrehistory = [
    ["2010-under-18-challenge", "precursor-event"],
    ["2010-11", "not-established"],
    ["2011-12", "not-established"],
    ["2012-13", "not-established"],
    ["2012-launch-approval", "launch-approved"]
  ];
  assert(
    JSON.stringify((topic.lineage?.prehistory ?? []).map((entry) => [entry.id, entry.status])) ===
      JSON.stringify(expectedPrehistory),
    "UEFA Youth League prehistory must distinguish the precursor, non-seasons and launch approval"
  );
  for (const entry of topic.lineage.prehistory) {
    const label = `lineage:${entry.id}`;
    assert(entry.summary?.zh && entry.summary?.en, `Missing summary on ${label}`);
    if (entry.status === "not-established") {
      assert(entry.champion === null && entry.runner_up === null, `Non-season must not have finalists on ${label}`);
      assert(!("entrant_count" in entry) && !("matches" in entry), `Non-season must not contain competition records on ${label}`);
    } else if (entry.date_precision === "month") {
      assert(/^\d{4}-\d{2}$/.test(entry.date), `Invalid month-precision date on ${label}`);
    } else {
      assert(entry.date_precision === "day" && isIsoDate(entry.date), `Invalid day-precision date on ${label}`);
    }
    validateSourceIds(entry, label);
  }

  validateSourceIds(topic.qualification, "qualification");
  for (const path of topic.qualification.paths ?? []) {
    validateSourceIds(path, `qualification:${path.id}`);
  }
  for (const rule of topic.player_eligibility?.rules ?? []) {
    validateSourceIds(rule, `player_eligibility:${rule.id}`);
  }

  const expectedHistoricalSeasonIds = [
    "2013-14", "2014-15", "2015-16", "2016-17", "2017-18",
    "2018-19", "2019-20", "2020-21", "2021-22", "2022-23"
  ];
  assert(
    JSON.stringify(topic.historical_season_index.map((season) => season.id)) ===
      JSON.stringify(expectedHistoricalSeasonIds),
    "UEFA Youth League historical seasons must be complete and chronological"
  );
  assert(
    topic.historical_season_index[0]?.label === topic.lineage.first_official_season,
    "UEFA Youth League historical index must begin with the first official season"
  );
  for (const season of topic.historical_season_index) {
    const label = `historical_season:${season.id}`;
    assert(season.competition_id === "uefa-youth-league", `Invalid competition_id on ${label}`);
    assert(season.competition_name === "UEFA Youth League", `Invalid competition_name on ${label}`);
    assert(season.organizer === "UEFA" && season.age_category === "Under-19", `Invalid scope on ${label}`);
    assert(
      ["completed", "completed-delayed", "cancelled"].includes(season.status),
      `Invalid status on ${label}`
    );
    assert(Number.isInteger(season.entrant_count) && season.entrant_count > 0, `Invalid entrant_count on ${label}`);
    assert(Array.isArray(season.paths) && season.paths.length > 0, `Missing qualification paths on ${label}`);
    assert(season.format_summary?.zh && season.format_summary?.en, `Missing format summary on ${label}`);
    assert(typeof season.source_version === "string" && season.source_version.length > 0, `Missing source_version on ${label}`);
    assert(isIsoDate(season.source_checked_at), `Invalid source_checked_at on ${label}`);
    assert(
      typeof season.source_conflict_note === "string" && season.source_conflict_note.length > 0,
      `Missing source_conflict_note on ${label}`
    );
    assert(season.coverage?.participating_teams, `Missing participating-team coverage on ${label}`);
    assert(season.coverage?.knockout_matches && season.coverage?.all_matches, `Missing match coverage on ${label}`);
    if (season.status === "cancelled") {
      assert(season.id === "2020-21", `Unexpected cancelled UEFA Youth League season: ${season.id}`);
      assert(season.start_date === null && season.end_date === null, `Cancelled season must not invent dates on ${label}`);
      assert(season.champion === null && season.runner_up === null && season.final === null, `Cancelled season must not have a winner on ${label}`);
      assert(season.semi_finalists.length === 0 && season.top_scorers.length === 0, `Cancelled season must not have final-stage records on ${label}`);
      assert(season.coverage.all_matches === "not-played", `Cancelled season match status must be not-played on ${label}`);
      assert(!season.teams_by_path, `Cancelled season must not expose actual participating teams on ${label}`);
      assert(
        season.coverage.participating_teams === "draw-published-not-played",
        `Cancelled season must distinguish published draw teams on ${label}`
      );
      const drawPaths = season.published_draw_teams_by_path ?? {};
      assert(
        JSON.stringify(Object.keys(drawPaths).sort()) ===
          JSON.stringify(["champions_league", "domestic_champions"]),
        `Cancelled season must preserve both published draw paths on ${label}`
      );
      const drawTeams = Object.values(drawPaths).flat();
      assert(drawTeams.length === season.entrant_count, `Published draw team count does not match entrant_count on ${label}`);
      assert(new Set(drawTeams).size === drawTeams.length, `Duplicate published draw team on ${label}`);
      assert(
        Object.values(drawPaths).every((teams) => teams.length === 32),
        `Cancelled season must have 32 published draw teams per path on ${label}`
      );
    } else {
      assert(isIsoDate(season.start_date) && isIsoDate(season.end_date), `Invalid season dates on ${label}`);
      assert(season.champion && season.runner_up, `Missing finalists on ${label}`);
      assert(Array.isArray(season.semi_finalists) && season.semi_finalists.length === 2, `Invalid semi-finalists on ${label}`);
      assert(Array.isArray(season.top_scorers) && season.top_scorers.length > 0, `Missing top scorers on ${label}`);
      for (const scorer of season.top_scorers) {
        assert(scorer.name && scorer.club, `Incomplete top scorer on ${label}`);
        assert(Number.isInteger(scorer.goals) && scorer.goals > 0, `Invalid top-scorer goals on ${label}`);
      }
      assert(isIsoDate(season.final?.date), `Invalid final date on ${label}`);
      assert(season.final.home && season.final.away && season.final.score, `Incomplete final on ${label}`);
      assert(season.final.venue && season.final.city && season.final.country, `Missing final venue on ${label}`);
      assert(season.coverage.participating_teams === "complete", `Historical entrant coverage must be complete on ${label}`);
      const expectedTeamPathKeys = season.paths.map((path) => ({
        "uefa-champions-league-path": "champions_league",
        "domestic-champions-path": "domestic_champions"
      })[path]);
      assert(expectedTeamPathKeys.every(Boolean), `Unknown historical qualification path on ${label}`);
      assert(
        JSON.stringify(Object.keys(season.teams_by_path ?? {}).sort()) ===
          JSON.stringify(expectedTeamPathKeys.sort()),
        `Historical team paths do not match declared paths on ${label}`
      );
      const historicalTeams = Object.values(season.teams_by_path).flat();
      assert(historicalTeams.length === season.entrant_count, `Historical team count does not match entrant_count on ${label}`);
      assert(new Set(historicalTeams).size === historicalTeams.length, `Duplicate historical team across paths on ${label}`);
      assert(
        season.teams_by_path.champions_league.length === 32,
        `Historical Champions League path must contain 32 teams on ${label}`
      );
      if (season.id >= "2015-16") {
        assert(
          season.teams_by_path.domestic_champions.length === 32,
          `Historical domestic champions path must contain 32 teams on ${label}`
        );
      }
    }
    validateSourceIds(season, label);
  }

  const seasonIds = new Set();
  for (const season of topic.seasons) {
    assert(season.id && !seasonIds.has(season.id), `Duplicate UEFA Youth League season: ${season.id}`);
    seasonIds.add(season.id);
    assert(Number.isInteger(season.entrant_count) && season.entrant_count > 0, `Invalid entrant_count on ${season.id}`);
    const teams = Object.values(season.teams_by_path ?? {}).flat();
    assert(teams.length === season.entrant_count, `Team count does not match entrant_count on ${season.id}`);
    assert(new Set(teams).size === teams.length, `Duplicate team within UEFA Youth League season ${season.id}`);
    assert(Array.isArray(season.knockout) && season.knockout.length === 7, `Expected seven quarter-final onward matches on ${season.id}`);
    for (const match of season.knockout) {
      assert(isIsoDate(match.date), `Invalid knockout date on ${season.id}`);
      assert(match.home && match.away && match.score, `Incomplete knockout match on ${season.id}`);
    }
    for (const scorer of season.top_scorers ?? []) {
      assert(Number.isInteger(scorer.goals) && scorer.goals >= 0, `Invalid top-scorer goals on ${season.id}`);
    }
    validateSourceIds(season, `season:${season.id}`);
  }

  const playerRecordIds = new Set();
  for (const player of topic.cjk_players ?? []) {
    assert(player.id && !playerRecordIds.has(player.id), `Duplicate UEFA Youth League player record: ${player.id}`);
    playerRecordIds.add(player.id);
    assert(seasonIds.has(player.season_id), `Unknown UEFA Youth League season on ${player.id}`);
    assert(["CHN", "JPN", "KOR"].includes(player.country_code), `Invalid CJK nationality on ${player.id}`);
    assert(["appeared", "registered-only"].includes(player.status), `Invalid participation status on ${player.id}`);
    for (const field of ["appearances", "starts", "minutes", "goals", "assists"]) {
      assert(Number.isInteger(player[field]) && player[field] >= 0, `Invalid ${field} on ${player.id}`);
    }
    assert(player.starts <= player.appearances, `Starts exceed appearances on ${player.id}`);
    if (player.status === "registered-only") {
      assert(player.appearances === 0 && player.minutes === 0, `Registered-only player has appearance statistics: ${player.id}`);
    } else {
      assert(player.appearances > 0, `Appeared player has no appearances: ${player.id}`);
    }
    if (player.player_id !== null) {
      assert(playerIds.has(player.player_id), `Unknown linked player_id on ${player.id}`);
    }
    validateSourceIds(player, `cjk_player:${player.id}`);
  }

  for (const boundary of topic.boundary_watch ?? []) {
    assert(boundary.status === "provisional" || boundary.status === "verified", `Invalid boundary status on ${boundary.id}`);
    validateSourceIds(boundary, `boundary_watch:${boundary.id}`);
  }

  const spotlightCounts = new Map();
  for (const spotlight of topic.other_player_spotlights ?? []) {
    assert(seasonIds.has(spotlight.season_id), `Unknown spotlight season: ${spotlight.season_id}`);
    spotlightCounts.set(spotlight.season_id, (spotlightCounts.get(spotlight.season_id) ?? 0) + 1);
    validateSourceIds(spotlight, `spotlight:${spotlight.season_id}:${spotlight.name}`);
  }
  for (const [seasonId, count] of spotlightCounts) {
    assert(count <= 12, `Too many non-CJK spotlights on ${seasonId}: ${count}`);
  }
}

function validateScoutingWatchlist(watchlist, players) {
  assert(watchlist?.schema_version === 2, "Invalid scouting watchlist schema_version");
  assert(watchlist.source?.name === "Football Talent Scout", "Invalid scouting watchlist source");
  assert(watchlist.source?.source_tier === "S2", "Football Talent Scout must remain an S2 source");
  assert(isIsoDate(watchlist.source?.checked_at), "Invalid scouting watchlist source checked_at");
  assert(
    watchlist.source?.url === "https://footballtalentscout.net/" &&
      watchlist.source?.terms_url?.startsWith("https://footballtalentscout.net/"),
    "Scouting watchlist source links must use the official FTS site"
  );
  assert(
    typeof watchlist.source?.caveat?.zh === "string" &&
      typeof watchlist.source?.caveat?.en === "string",
    "Scouting watchlist requires a bilingual source caveat"
  );

  const records = watchlist.records ?? [];
  const recordIds = new Set();
  const countries = new Set();
  const playerMap = new Map(players.map((player) => [player.id, player]));
  const allowedReportTypes = new Set(["image-report", "talent-of-the-day", "player-profile", "guest-report"]);
  const allowedSourceScopes = new Set(["individual", "country-index", "category-index"]);
  const forbiddenFactFields = ["registration_club", "national_team", "market_value", "verification"];

  for (const record of records) {
    assert(!recordIds.has(record.id), `Duplicate scouting watchlist id: ${record.id}`);
    recordIds.add(record.id);
    countries.add(record.country);
    assert(typeof record.name === "string" && record.name.length > 0, `Missing scouting name on ${record.id}`);
    assert(Number.isInteger(record.birth_year) && record.birth_year >= 2000 && record.birth_year <= 2010, `Invalid scouting birth_year on ${record.id}`);
    assert(allowedReportTypes.has(record.report_type), `Invalid scouting report_type on ${record.id}`);
    assert(allowedSourceScopes.has(record.source_scope), `Invalid scouting source_scope on ${record.id}`);
    assert(
      record.potential_rating === null ||
        (typeof record.potential_rating === "number" &&
          record.potential_rating >= 1 &&
          record.potential_rating <= 10 &&
          Number.isInteger(record.potential_rating * 2)),
      `Invalid scouting potential_rating on ${record.id}`
    );
    assert(
      typeof record.summary?.zh === "string" && typeof record.summary?.en === "string",
      `Missing bilingual scouting summary on ${record.id}`
    );
    assert(record.source_url?.startsWith("https://footballtalentscout.net/"), `Invalid scouting source_url on ${record.id}`);
    assert(isIsoDate(record.source_checked_at), `Invalid scouting source_checked_at on ${record.id}`);
    for (const field of forbiddenFactFields) {
      assert(record[field] === undefined, `Scouting watchlist must not override ${field} on ${record.id}`);
    }
    if (record.player_id) {
      const player = playerMap.get(record.player_id);
      assert(player, `Unknown scouting player_id on ${record.id}: ${record.player_id}`);
      assert(player.country === record.country, `Scouting country mismatch on ${record.id}`);
      assert(Number(player.birth_date.slice(0, 4)) === record.birth_year, `Scouting birth year mismatch on ${record.id}`);
      const knownNames = [player.name, player.local_name, ...Object.values(player.names ?? {})]
        .map(normalizeIdentityName);
      assert(knownNames.includes(normalizeIdentityName(record.name)), `Scouting name mismatch on ${record.id}`);
    }
  }

  assert(records.length === 30, `Expected 30 scouting watchlist records, found ${records.length}`);
  assert(countries.size === 8, `Expected 8 scouting watchlist countries, found ${countries.size}`);
  assert(watchlist.scope?.record_count === records.length, "Scouting watchlist record_count mismatch");
  assert(watchlist.scope?.country_count === countries.size, "Scouting watchlist country_count mismatch");

  const collectionIds = new Set();
  for (const collection of watchlist.related_collections ?? []) {
    assert(!collectionIds.has(collection.id), `Duplicate scouting collection id: ${collection.id}`);
    collectionIds.add(collection.id);
    assert(typeof collection.name?.zh === "string" && typeof collection.name?.en === "string", `Missing scouting collection name on ${collection.id}`);
    assert(collection.url?.startsWith("https://footballtalentscout.net/"), `Invalid scouting collection URL on ${collection.id}`);
  }
  assert(collectionIds.size === 6, `Expected 6 scouting collections, found ${collectionIds.size}`);

  const sourceAudits = watchlist.source_audits ?? [];
  assert(sourceAudits.length === 1, `Expected one scouting source audit, found ${sourceAudits.length}`);
  const auditIds = new Set();
  const leadIds = new Set();
  for (const audit of sourceAudits) {
    assert(!auditIds.has(audit.id), `Duplicate scouting source audit id: ${audit.id}`);
    auditIds.add(audit.id);
    assert(audit.source?.name === "Eyeball", `Unexpected scouting audit source on ${audit.id}`);
    assert(audit.source?.source_tier === "S3", `Eyeball must remain an S3 source on ${audit.id}`);
    assert(audit.source?.url === "https://www.eyeball.club/", `Invalid Eyeball source URL on ${audit.id}`);
    assert(audit.source?.portal_url === "https://portal.eyeball.club/", `Invalid Eyeball portal URL on ${audit.id}`);
    assert(audit.source?.access_status === "login-required", `Invalid Eyeball access status on ${audit.id}`);
    assert(isIsoDate(audit.source?.checked_at), `Invalid Eyeball audit date on ${audit.id}`);
    assert(
      typeof audit.source?.caveat?.zh === "string" && typeof audit.source?.caveat?.en === "string",
      `Missing Eyeball bilingual caveat on ${audit.id}`
    );
    assert(audit.scope?.named_afc_player_count === 0, `Public Eyeball audit must not claim named AFC players on ${audit.id}`);
    const leads = audit.asia_linked_leads ?? [];
    assert(audit.scope?.asia_linked_lead_count === leads.length, `Eyeball lead count mismatch on ${audit.id}`);
    for (const lead of leads) {
      assert(!leadIds.has(lead.id), `Duplicate Eyeball lead id: ${lead.id}`);
      leadIds.add(lead.id);
      assert(typeof lead.name === "string" && lead.name.length > 0, `Missing Eyeball lead name on ${lead.id}`);
      assert(Number.isInteger(lead.birth_year) && lead.birth_year >= 2000 && lead.birth_year <= 2010, `Invalid Eyeball lead birth_year on ${lead.id}`);
      assert(typeof lead.nationality === "string" && lead.nationality.length > 0, `Missing Eyeball lead nationality on ${lead.id}`);
      assert(lead.destination_association === "Saudi Arabia", `Unexpected Eyeball destination association on ${lead.id}`);
      assert(lead.relationship === "destination-club-in-afc-member", `Invalid Eyeball relationship on ${lead.id}`);
      assert(lead.afc_national_player === false, `Eyeball Asia-linked lead must not masquerade as an AFC-national player: ${lead.id}`);
      assert(
        lead.source_url?.startsWith("https://www.linkedin.com/posts/eyeballfootball_"),
        `Invalid public Eyeball lead URL on ${lead.id}`
      );
      assert(isIsoDate(lead.source_checked_at), `Invalid Eyeball lead check date on ${lead.id}`);
      assert(
        lead.official_verification?.url?.startsWith("https://www.spl.com.sa/") &&
          isIsoDate(lead.official_verification?.checked_at) &&
          typeof lead.official_verification?.claim_scope === "string",
        `Missing official Saudi Pro League verification on ${lead.id}`
      );
      assert(
        typeof lead.note?.zh === "string" && typeof lead.note?.en === "string",
        `Missing Eyeball bilingual note on ${lead.id}`
      );
    }
    assert(leads.length === 4, `Expected four public Eyeball Asia-linked leads, found ${leads.length}`);
  }
}

export function validatePlayerCompetitionReference(player, entry, tournamentIds, playerSourceFiles = {}) {
  const sourcePath = playerSourceFiles[player.id] ?? "data/raw/players/<unknown>.json";
  assert(
    !entry.competition_id || tournamentIds.has(entry.competition_id),
    `Unknown competition_id "${entry.competition_id}" at ${sourcePath}#/${player.id}/tournament_participation`
  );
}

export async function validateData(
  referenceDate = new Date().toISOString().slice(0, 10),
  { lifecycle = "error" } = {}
) {
  assert(isIsoDate(referenceDate), `Invalid validation reference date: ${referenceDate}`);
  assert(LIFECYCLE_MODES.has(lifecycle), `Invalid lifecycle mode: ${lifecycle}`);
  const lifecycleIssues = [];
  const checkLifecycle = (check) => {
    try {
      check();
    } catch (error) {
      lifecycleIssues.push(error.message);
    }
  };
  await validateJsonSchemas({ includeSite: false });
  const dataset = await loadDataset();
  validateBigFiveDebutForecastInput(dataset.bigFiveDebutForecast, dataset.players);
  validateBigFiveU19Appearances(dataset.bigFiveU19Appearances);
  const playerNameOverrides = JSON.parse(
    await fs.readFile(path.join(paths.raw, "player-name-overrides.json"), "utf8")
  );
  validateForecastInput(await loadForecastInput());
  const playerIds = new Set();
  const playerIdentityKeys = new Map();
  const tournamentIds = new Set(dataset.tournaments.map((item) => item.id));
  const overseasBucketIds = new Set(dataset.overseasHistory.bucket_definition ?? []);
  const youthCompetitionIds = validateYouthDevelopmentSystems(dataset.youthDevelopmentSystems);
  const issue16Squads = new Map([
    ["Japan|afc-u17-2026", []],
    ["Japan|afc-u23-2026", []],
    ["Korea Republic|afc-u17-2026", []],
    ["Korea Republic|afc-u23-2026", []]
  ]);
  const completeSquads = new Map(
    [...completeSquadExpectations.keys()].map((squadKey) => [squadKey, []])
  );
  const allSquadEntries = new Map();
  const issue54UzbekistanU17 = [];
  let nativeNameAuditCount = 0;

  for (const player of dataset.players) {
    for (const field of requiredPlayerFields) {
      assert(player[field] !== undefined, `Missing player field "${field}" on ${player.id}`);
    }

    assert(!playerIds.has(player.id), `Duplicate player id: ${player.id}`);
    assert(isIsoDate(player.birth_date), `Invalid birth_date for ${player.id}`);
    if (player.birth_place !== undefined) {
      assert(typeof player.birth_place === "string" && player.birth_place.length > 0, `Invalid birth_place for ${player.id}`);
    }
    if (player.secondary_positions !== undefined) {
      assert(Array.isArray(player.secondary_positions), `Invalid secondary_positions for ${player.id}`);
      assert(new Set(player.secondary_positions).size === player.secondary_positions.length, `Duplicate secondary_positions on ${player.id}`);
      for (const position of player.secondary_positions) {
        assert(typeof position === "string" && position.length > 0, `Invalid secondary position on ${player.id}`);
        assert(position !== player.primary_position, `Primary position repeated as secondary on ${player.id}`);
      }
    }
    if (player.preferred_foot !== undefined) {
      assert(["left", "right", "both"].includes(player.preferred_foot), `Invalid preferred_foot for ${player.id}`);
    }
    validatePlayerNames(player);
    if (nativeNameAuditCountries.has(player.country)) {
      nativeNameAuditCount += 1;
      validateNativeNameAudit(player, playerNameOverrides[player.id]);
      assert(
        allowedOrganizationTypes.has(player.registration_club?.organization_type),
        `Missing audited registration organization_type on ${player.id}`
      );
      const currentPathway = player.training_pathway.find(
        (step) => step.organization === player.registration_club.name
      );
      if (currentPathway) {
        assert(
          currentPathway.organization_type === player.registration_club.organization_type,
          `Audited pathway organization type differs from registration on ${player.id}`
        );
      }
    }
    assert(
      typeof player.registration_club?.name === "string" &&
        typeof player.registration_club?.country === "string",
      `Invalid registration_club for ${player.id}`
    );
    const registrationStatus = player.registration_club.status ?? "current";
    assert(
      allowedRegistrationClubStatuses.has(registrationStatus),
      `Invalid registration_club status on ${player.id}`
    );
    if (player.registration_club.as_of !== undefined) {
      assert(isIsoDate(player.registration_club.as_of), `Invalid registration_club as_of on ${player.id}`);
    }
    if (player.registration_club.joined_date !== undefined) {
      assert(isIsoDate(player.registration_club.joined_date), `Invalid registration_club joined_date on ${player.id}`);
    }
    if (player.registration_club.contract_expires !== undefined) {
      assert(isIsoDate(player.registration_club.contract_expires), `Invalid registration_club contract_expires on ${player.id}`);
      if (player.registration_club.joined_date !== undefined) {
        assert(
          player.registration_club.contract_expires >= player.registration_club.joined_date,
          `registration_club contract expires before joined_date on ${player.id}`
        );
      }
    }
    if (registrationStatus === "tournament-snapshot") {
      assert(
        isIsoDate(player.registration_club.as_of),
        `Tournament registration snapshot requires as_of on ${player.id}`
      );
    }
    if (player.registration_club.organization_type !== undefined) {
      assert(
        allowedOrganizationTypes.has(player.registration_club.organization_type),
        `Invalid registration club organization_type on ${player.id}`
      );
    }
    if (player.registration_club.parent_organization !== undefined) {
      validateOrganizationReference(player.registration_club.parent_organization, `${player.id}.parent_organization`);
    }
    if (player.registration_club.education_partner !== undefined) {
      validateOrganizationReference(player.registration_club.education_partner, `${player.id}.education_partner`);
    }
    assert(player.training_pathway.length > 0, `Empty training_pathway for ${player.id}`);
    for (const step of player.training_pathway) {
      assert(
        typeof step.stage_label === "string" &&
          typeof step.organization === "string" &&
          typeof step.country === "string",
        `Invalid training_pathway step on ${player.id}`
      );
      if (step.pathway_meta !== undefined) {
        assert(Array.isArray(step.pathway_meta), `Invalid pathway_meta on ${player.id}`);
      }
      if (step.organization_type !== undefined) {
        assert(allowedOrganizationTypes.has(step.organization_type), `Invalid pathway organization_type on ${player.id}`);
      }
      if (step.competition_context_ids !== undefined) {
        assert(Array.isArray(step.competition_context_ids), `Invalid competition_context_ids on ${player.id}`);
        for (const contextId of step.competition_context_ids) {
          assert(youthCompetitionIds.has(contextId), `Unknown youth competition context ${contextId} on ${player.id}`);
        }
      }
      if (step.parent_organization !== undefined) {
        validateOrganizationReference(step.parent_organization, `${player.id}.pathway.parent_organization`);
      }
      if (step.education_partner !== undefined) {
        validateOrganizationReference(step.education_partner, `${player.id}.pathway.education_partner`);
      }
    }
    assert(player.external_links.length > 0, `Empty external_links for ${player.id}`);
    for (const link of player.external_links) {
      validateExternalLink(link, player.id);
    }
    if (player.source_layers !== undefined) {
      assert(Array.isArray(player.source_layers), `Invalid source_layers on ${player.id}`);
      for (const layer of player.source_layers) {
        validateSourceLayer(layer, player.id);
      }
    }
    for (const entry of player.tournament_participation) {
      validatePlayerCompetitionReference(player, entry, tournamentIds, dataset.playerSourceFiles);
      assert(
        allowedSquadStatuses.has(entry.squad_status),
        `Invalid squad_status "${entry.squad_status}" on player ${player.id}`
      );
      if (entry.roster_status !== undefined) {
        assert(
          allowedPlayerRosterStatuses.has(entry.roster_status),
          `Invalid roster_status "${entry.roster_status}" on player ${player.id}`
        );
      }
      if (entry.headline !== undefined) {
        assert(
          typeof entry.headline?.zh === "string" &&
            entry.headline.zh.length > 0 &&
            typeof entry.headline?.en === "string" &&
            entry.headline.en.length > 0,
          `Invalid participation headline on ${player.id}`
        );
      }
      if (chinaDomestic2026CompetitionIds.has(entry.competition_id)) {
        assert(entry.season === "2026", `Invalid season on ${entry.competition_id} for ${player.id}`);
        assert(
          allowedChinaDomesticCompetitionLevels.has(entry.competition_level),
          `Invalid competition_level on ${entry.competition_id} for ${player.id}`
        );
        assert(
          allowedParticipationStatisticsStatuses.has(entry.statistics_status),
          `Invalid statistics_status on ${entry.competition_id} for ${player.id}`
        );
        for (const field of ["appearances", "starts", "substitute_appearances", "goals", "minutes"]) {
          assert(field in entry, `Missing ${field} on ${entry.competition_id} for ${player.id}`);
          assert(
            entry[field] === null || (Number.isInteger(entry[field]) && entry[field] >= 0),
            `Invalid ${field} on ${entry.competition_id} for ${player.id}`
          );
        }
        if (
          entry.appearances !== null &&
          entry.starts !== null &&
          entry.substitute_appearances !== null
        ) {
          assert(
            entry.starts + entry.substitute_appearances === entry.appearances,
            `Starts and substitute appearances do not add up on ${entry.competition_id} for ${player.id}`
          );
        }
        assert(/^2026-\d{2}-\d{2}$/.test(entry.stats_as_of), `Invalid stats_as_of on ${entry.competition_id} for ${player.id}`);
        assert(
          /^2026-\d{2}-\d{2}$/.test(entry.source_checked_at),
          `Invalid source_checked_at on ${entry.competition_id} for ${player.id}`
        );
        assert(
          Array.isArray(entry.statistics_sources) && entry.statistics_sources.length > 0,
          `Missing statistics_sources on ${entry.competition_id} for ${player.id}`
        );
        for (const url of entry.statistics_sources) {
          assert(/^https?:\/\//.test(url), `Invalid statistics source on ${entry.competition_id} for ${player.id}`);
        }
      }
      const issue16Squad = issue16Squads.get(`${player.country}|${entry.competition_id}`);
      if (issue16Squad !== undefined) {
        issue16Squad.push(player);
      }
      const completeSquad = completeSquads.get(`${player.country}|${entry.competition_id}`);
      if (
        completeSquad !== undefined &&
        entry.squad_status === "registered" &&
        entry.roster_status === "final-squad"
      ) {
        completeSquad.push({ player, entry });
      }
      const squadKey = `${player.country}|${entry.competition_id}`;
      const squadEntries = allSquadEntries.get(squadKey) ?? [];
      squadEntries.push({ player, entry });
      allSquadEntries.set(squadKey, squadEntries);
    }
    if (
      player.country === "Uzbekistan" &&
      player.tournament_participation.some(
        (entry) => entry.competition_id === "afc-u17-2026" && entry.squad_status === "registered"
      )
    ) {
      issue54UzbekistanU17.push(player);
    }
    validateVerificationBlock(player.verification, player.id);
    for (const identityKey of getIdentityKeys(player)) {
      const previousPlayer = playerIdentityKeys.get(identityKey);
      if (previousPlayer !== undefined && previousPlayer.id !== player.id) {
        throw new Error(`Possible duplicate player identity: ${previousPlayer.id} and ${player.id}`);
      }
      playerIdentityKeys.set(identityKey, player);
    }
    if (player.league_system_override !== undefined) {
      assert(
        typeof player.league_system_override === "string" && player.league_system_override.length > 0,
        `Invalid league_system_override on ${player.id}`
      );
    }
    if (player.overseas_bucket_override !== undefined) {
      assert(
        overseasBucketIds.has(player.overseas_bucket_override),
        `Invalid overseas_bucket_override on ${player.id}`
      );
    }
    assert(player.market_value !== undefined, `Missing market_value coverage on ${player.id}`);
    validateMarketValueSeries(player.market_value, player.id);
    assert(Array.isArray(player.market_value.alternatives), `Invalid market_value alternatives on ${player.id}`);
    for (const [index, alternative] of player.market_value.alternatives.entries()) {
      validateMarketValueSeries(alternative, player.id, `market_value.alternatives[${index}]`);
    }
    validateChinaOverseasStatus(player);

    playerIds.add(player.id);
  }

  assert(nativeNameAuditCount === 294, `Expected 294 audited CJK/Uzbek players, found ${nativeNameAuditCount}`);

  const chinaOverseasStatusCounts = countOverseasStatuses(dataset.players);
  const chinaForeignRegistrationCount = dataset.players.filter(
    (player) => normalizeCountry(player.country) === "china" && hasForeignRegistration(player)
  ).length;
  assert(
    chinaOverseasStatusCounts["active-registered"] === chinaForeignRegistrationCount,
    `China active-registered count ${chinaOverseasStatusCounts["active-registered"]} does not match foreign registrations ${chinaForeignRegistrationCount}`
  );

  const issue16Players = [...issue16Squads.values()].flat();
  for (const [squadKey, squad] of issue16Squads) {
    assert(squad.length === 23, `Expected 23 players in issue #16 squad ${squadKey}, found ${squad.length}`);
  }
  assert(issue16Players.length === 92, `Expected 92 issue #16 players, found ${issue16Players.length}`);
  for (const player of issue16Players) {
    assert(
      allowedOrganizationTypes.has(player.registration_club.organization_type),
      `Missing issue #16 organization_type on ${player.id}`
    );
    const afcLayers = (player.source_layers ?? []).filter((layer) => layer.type === "afc-registration");
    assert(afcLayers.length === 1, `Expected one AFC registration source on ${player.id}`);
    const currentPathway = player.training_pathway.find(
      (step) => step.organization === player.registration_club.name
    );
    assert(currentPathway !== undefined, `Current registration missing from pathway on ${player.id}`);
    assert(
      currentPathway.organization_type === player.registration_club.organization_type,
      `Pathway organization type differs from current registration on ${player.id}`
    );
  }

  assert(
    issue54UzbekistanU17.length === 23,
    `Expected 23 Uzbekistan AFC U17 2026 players, found ${issue54UzbekistanU17.length}`
  );
  const issue54JerseyNumbers = issue54UzbekistanU17
    .map((player) =>
      player.tournament_participation.find((entry) => entry.competition_id === "afc-u17-2026")
        ?.shirt_number
    )
    .sort((left, right) => left - right);
  assert(
    issue54JerseyNumbers.every((number, index) => number === index + 1),
    `Invalid Uzbekistan AFC U17 2026 jersey sequence: ${issue54JerseyNumbers.join(", ")}`
  );
  for (const player of issue54UzbekistanU17) {
    assert(
      player.external_links.some(
        (link) => link.type === "official" && link.url.includes("AFC-U17-Asian-Cup-Saudi-Arabia-2026")
      ),
      `Missing AFC final-squad source on ${player.id}`
    );
  }
  for (const playerId of issue16DeepSampleIds) {
    const player = issue16Players.find((candidate) => candidate.id === playerId);
    assert(player !== undefined, `Missing issue #16 deep sample ${playerId}`);
    const afcUrls = new Set(
      player.source_layers.filter((layer) => layer.type === "afc-registration").map((layer) => layer.url)
    );
    const independentLayers = player.source_layers.filter(
      (layer) => layer.type !== "afc-registration" && !afcUrls.has(layer.url)
    );
    assert(independentLayers.length > 0, `Missing independent official source layer on ${playerId}`);
  }

  for (const [squadKey, expectedCount] of completeSquadExpectations) {
    const squad = completeSquads.get(squadKey);
    const actualCount = squad.length;
    assert(actualCount === expectedCount, `Expected ${expectedCount} players in ${squadKey}, found ${actualCount}`);
    assert(
      new Set(squad.map(({ player }) => player.id)).size === expectedCount,
      `Expected ${expectedCount} distinct players in ${squadKey}`
    );
    const numbers = [];
    for (const { player, entry } of squad) {
      assert(entry.squad_status === "registered", `Invalid final registration status on ${player.id} in ${squadKey}`);
      assert(entry.roster_status === "final-squad", `Invalid final roster status on ${player.id} in ${squadKey}`);
      assert(
        Number.isInteger(entry.shirt_number) && entry.shirt_number >= 1 && entry.shirt_number <= 23,
        `Invalid shirt_number on ${player.id} in ${squadKey}`
      );
      numbers.push(entry.shirt_number);
      assert(
        player.registration_club.status === "tournament-snapshot" && isIsoDate(player.registration_club.as_of),
        `Missing tournament registration snapshot on ${player.id}`
      );
      if (player.country !== "Australia" && !/free agent/i.test(player.registration_club.name)) {
        assert(
          allowedOrganizationTypes.has(player.registration_club.organization_type),
          `Missing comparison organization_type on ${player.id}`
        );
      }
      const afcLayers = (player.source_layers ?? []).filter(
        (layer) => layer.type === "afc-registration" && layer.confidence === "high"
      );
      assert(afcLayers.length > 0, `Missing high-confidence AFC registration layer on ${player.id}`);
      assert(
        afcLayers.some((layer) => isIsoDate(layer.checked_at)),
        `Missing AFC registration checked_at on ${player.id}`
      );
    }
    numbers.sort((left, right) => left - right);
    const expectedNumbers =
      squadKey === "IR Iran|afc-u23-2026"
        ? [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 22, 23]
        : Array.from({ length: 23 }, (_, index) => index + 1);
    assert(
      numbers.every((number, index) => number === expectedNumbers[index]),
      `Invalid final-squad shirt-number sequence in ${squadKey}: ${numbers.join(", ")}`
    );
  }
  for (const squadKey of notApplicableSquadExpectations) {
    const finalSquadEntries = (allSquadEntries.get(squadKey) ?? []).filter(
      ({ entry }) => entry.roster_status === "final-squad"
    );
    assert(finalSquadEntries.length === 0, `Not-applicable comparison roster has players: ${squadKey}`);
  }
  const issue47Squad = completeSquads.get("Australia|afc-u20-2025");
  const issue47ShirtNumbers = new Set();
  for (const { player, entry } of issue47Squad) {
    assert(player.age_band === "u20", `Invalid Australia U20 age_band on ${player.id}`);
    assert(entry.roster_status === "final-squad", `Invalid Australia U20 roster_status on ${player.id}`);
    assert(
      Number.isInteger(entry.shirt_number) && entry.shirt_number >= 1 && entry.shirt_number <= 23,
      `Invalid Australia U20 shirt_number on ${player.id}`
    );
    assert(!issue47ShirtNumbers.has(entry.shirt_number), `Duplicate Australia U20 shirt_number ${entry.shirt_number}`);
    issue47ShirtNumbers.add(entry.shirt_number);
    assert(
      player.registration_club.status === "tournament-snapshot" &&
        isIsoDate(player.registration_club.as_of),
      `Missing Australia U20 registration snapshot on ${player.id}`
    );
    const afcLayers = (player.source_layers ?? []).filter((layer) => layer.type === "afc-registration");
    assert(afcLayers.length === 1, `Expected one AFC registration source on ${player.id}`);
    assert(afcLayers[0].confidence === "high", `AFC registration source must be high confidence on ${player.id}`);
  }
  for (const playerId of issue47DeepSampleIds) {
    const squadEntry = issue47Squad.find(({ player }) => player.id === playerId);
    assert(squadEntry !== undefined, `Missing issue #47 deep sample ${playerId}`);
    const independentOfficialLayers = squadEntry.player.source_layers.filter(
      (layer) => layer.type === "national-fa-profile" && /final report/i.test(layer.label)
    );
    assert(independentOfficialLayers.length > 0, `Missing issue #47 deep-sample match source on ${playerId}`);
  }

  const issue48Squad = completeSquads.get("Australia|afc-u17-2026");
  const issue48ShirtNumbers = new Set();
  for (const { player, entry } of issue48Squad) {
    assert(player.age_band === "u17", `Invalid Australia U17 age_band on ${player.id}`);
    assert(entry.roster_status === "final-squad", `Invalid Australia U17 roster_status on ${player.id}`);
    assert(
      Number.isInteger(entry.shirt_number) && entry.shirt_number >= 1 && entry.shirt_number <= 23,
      `Invalid Australia U17 shirt_number on ${player.id}`
    );
    assert(!issue48ShirtNumbers.has(entry.shirt_number), `Duplicate Australia U17 shirt_number ${entry.shirt_number}`);
    issue48ShirtNumbers.add(entry.shirt_number);
    assert(
      player.registration_club.status === "tournament-snapshot" &&
        isIsoDate(player.registration_club.as_of),
      `Missing Australia U17 registration snapshot on ${player.id}`
    );
    const afcLayers = (player.source_layers ?? []).filter((layer) => layer.type === "afc-registration");
    assert(afcLayers.length === 1, `Expected one AFC registration source on ${player.id}`);
    assert(afcLayers[0].confidence === "high", `AFC registration source must be high confidence on ${player.id}`);
  }
  for (const playerId of issue48DeepSampleIds) {
    const squadEntry = issue48Squad.find(({ player }) => player.id === playerId);
    assert(squadEntry !== undefined, `Missing issue #48 deep sample ${playerId}`);
    const afcUrls = new Set(
      squadEntry.player.source_layers
        .filter((layer) => layer.type === "afc-registration")
        .map((layer) => layer.url)
    );
    const independentOfficialLayers = squadEntry.player.source_layers.filter(
      (layer) => layer.type !== "afc-registration" && !afcUrls.has(layer.url)
    );
    assert(independentOfficialLayers.length > 0, `Missing issue #48 independent official source on ${playerId}`);
  }
  const henriqueOliveira = issue48Squad.find(
    ({ player }) => player.id === "au-henrique-oliveira-2009"
  )?.player;
  assert(
    /forward.*midfielder/i.test(henriqueOliveira?.verification?.notes ?? ""),
    "Australia U17 Henrique Oliveira position conflict must remain explicit"
  );

  for (const tournament of dataset.tournaments) {
    assert(isIsoDate(tournament.last_checked), `Invalid tournament last_checked: ${tournament.id}`);
    validateTournamentDateRange(tournament, "focus tournament");
    checkLifecycle(() => validateTournamentLifecycle(tournament, referenceDate));
    validateTournamentBroadcastPlan(tournament);
    validateTournamentTicketing(tournament);
    if (tournament.id === "fifa-world-cup-2030") {
      validateTournamentField(tournament);
      validateWorldCup2030(tournament);
    }
    if (tournament.latest_public_roster_view !== undefined) {
      const rosterView = tournament.latest_public_roster_view;
      assert(isIsoDate(rosterView.checked_at), `Invalid roster-view date: ${tournament.id}`);
      assert(
        Array.isArray(rosterView.groups) && rosterView.groups.length > 0,
        `Missing roster-view groups: ${tournament.id}`
      );
      const rosterEntries = rosterView.groups.flatMap((group) => {
        assert(group.label, `Missing roster-view group label: ${tournament.id}`);
        assert(Array.isArray(group.entries), `Invalid roster-view group entries: ${tournament.id}`);
        return group.entries;
      });
      for (const entry of rosterEntries) {
        assert(entry.player_id || entry.name, `Missing roster-view player identity: ${tournament.id}`);
        if (entry.player_id) {
          assert(playerIds.has(entry.player_id), `Unknown roster-view player_id on ${tournament.id}: ${entry.player_id}`);
        }
      }
      if (tournament.id === "shanghai-future-star-cup-men-u17-2026") {
        const shanghaiRosterEntries = rosterView.groups
          .filter((group) => group.team === "Shanghai U17")
          .flatMap((group) => group.entries ?? []);
        const arsenalRosterGroups = rosterView.groups.filter((group) => group.team === "Arsenal U17");
        const arsenalRosterEntries = arsenalRosterGroups.flatMap((group) => group.entries ?? []);
        assert(shanghaiRosterEntries.length === 23, "Shanghai Future Star Shanghai U17 tournament roster must remain 23 players");
        assert(arsenalRosterEntries.length === 22, "Shanghai Future Star Arsenal U17 tournament roster must remain 22 players");
        assert(
          new Set(arsenalRosterEntries.map((entry) => entry.squad_number)).size === 22,
          "Shanghai Future Star Arsenal U17 roster must use unique tournament numbers"
        );
        assert(
          JSON.stringify(arsenalRosterGroups.map((group) => group.entries.length)) === JSON.stringify([2, 8, 6, 6]),
          "Shanghai Future Star Arsenal U17 position split must remain 2-8-6-6"
        );
        const campEntries = tournament.china_camp_roster_view?.groups?.flatMap(
          (group) => group.entries ?? []
        ) ?? [];
        assert(campEntries.length === 28, "Shanghai Future Star China U17 camp roster must remain 28 players");
      }
    }
  }

  for (const country of dataset.overseasHistory.countries) {
    assert(Array.isArray(country.bucket_focus), `Invalid overseas bucket list for ${country.country}`);
    const trialRecordIds = new Set();
    for (const record of country.historical_trial_records ?? []) {
      assert(record.id && !trialRecordIds.has(record.id), `Duplicate historical trial record on ${country.country}: ${record.id}`);
      trialRecordIds.add(record.id);
      assert(record.name && record.local_name && record.position, `Missing historical trial identity on ${record.id}`);
      assert(record.club && record.country && record.period, `Missing historical trial destination on ${record.id}`);
      assert(["trial", "training-trial"].includes(record.event_type), `Invalid historical trial event_type on ${record.id}`);
      assert(record.status === "historical-trial-only", `Invalid historical trial status on ${record.id}`);
      assert(record.signed === false && record.registration_changed === false, `Historical trial must not imply signing or registration on ${record.id}`);
      assert(typeof record.summary === "string" && record.summary.length > 0, `Missing historical trial summary on ${record.id}`);
      assert(Array.isArray(record.source_links) && record.source_links.length > 0, `Missing historical trial sources on ${record.id}`);
      for (const source of record.source_links) {
        assert(source.label && /^https?:\/\//.test(source.url), `Invalid historical trial source on ${record.id}`);
      }
    }
    if (country.big_five_appearance_checklist !== undefined) {
      validateBigFiveChecklist(
        country.big_five_appearance_checklist,
        country.country,
        country.featured_records
      );
    }
    if (country.country === "China PR") {
      validateChinaNaturalizedPlayers(country.naturalized_players, country.featured_records);
    }
    if (country.featured_records !== undefined) {
      assert(
        Array.isArray(country.featured_records),
        `Invalid featured_records list for ${country.country}`
      );
      country.featured_records.forEach((record) =>
        validateOverseasRecord(record, country.country, overseasBucketIds)
      );
    }
  }
  validateActiveOverseasRecords(dataset.overseasHistory, dataset.europeTopLeaguesJapanKorea);
  validateOverseasMarketValuePeakRanking(
    dataset.overseasHistory.market_value_peak_ranking,
    dataset.overseasHistory
  );
  validateChineseHeritagePlayers(dataset.overseasHistory.chinese_heritage_players);
  validateOverseasSupportPolicies(dataset.overseasHistory.overseas_support_policies);
  validateOverseasTrainingPrograms(
    dataset.overseasHistory.overseas_training_programs,
    dataset.dossiers,
    dataset.overseasHistory
  );
  validateEuropeTopLeaguesJapanKorea(dataset.europeTopLeaguesJapanKorea);
  await validatePlayerPhotos(dataset.playerPhotos, dataset);
  validateWomenFootball(dataset.womenFootball);
  for (const edition of dataset.womenFootball?.u17_world_cup?.editions ?? []) {
    if (edition.date_range) {
      checkLifecycle(() => validateTournamentLifecycle(edition, referenceDate));
    }
  }
  validateSpainFootballSystem(
    dataset.spainFootballSystem,
    playerIds,
    new Set(
      dataset.overseasHistory.countries.flatMap((country) =>
        (country.featured_records ?? []).map((record) => record.id)
      )
    )
  );

  for (const dossier of dataset.dossiers) {
    assert(dossier.id && dossier.name, "Dossier must include id and name");
    assert(isIsoDate(dossier.last_reviewed), `Invalid dossier date: ${dossier.id}`);
    assert(Array.isArray(dossier.timeline), `Invalid dossier timeline: ${dossier.id}`);
    assert(Array.isArray(dossier.roster_views), `Invalid dossier roster views: ${dossier.id}`);
    if (dossier.supporting_documents !== undefined) {
      assert(
        Array.isArray(dossier.supporting_documents),
        `Invalid dossier supporting documents: ${dossier.id}`
      );
    }
    if (dossier.link_audit !== undefined) {
      assert(isIsoDate(dossier.link_audit.checked_at), `Invalid link audit date: ${dossier.id}`);
      assert(Array.isArray(dossier.link_audit.players), `Invalid link audit players: ${dossier.id}`);
    }
    if (dossier.search_disambiguation !== undefined) {
      assert(
        isIsoDate(dossier.search_disambiguation.checked_at),
        `Invalid search disambiguation date: ${dossier.id}`
      );
      assert(
        Array.isArray(dossier.search_disambiguation.search_hygiene),
        `Invalid search hygiene list: ${dossier.id}`
      );
      assert(
        Array.isArray(dossier.search_disambiguation.confusing_entities),
        `Invalid confusing entities list: ${dossier.id}`
      );
    }
    if (youthProjectDossierIds.has(dossier.id)) validateYouthProjectDossier(dossier, playerIds);
  }

  const comparisonRosterMetadata = new Map();
  const comparisonCandidateMetadata = new Map();
  for (const tournament of dataset.tournamentArchive) {
    assert(tournament.id && tournament.competition_name, "Archive tournament must include id and competition_name");
    validateTournamentDateRange(tournament);
    checkLifecycle(() => validateTournamentLifecycle(tournament, referenceDate));
    if (historicalChinaPlayerStatTournamentIds.has(tournament.id)) {
      validateHistoricalChinaPlayerStats(tournament);
    }
    assert(Array.isArray(tournament.source_links), `Invalid source_links on ${tournament.id}`);
    assert(Array.isArray(tournament.china_matches), `Invalid china_matches on ${tournament.id}`);
    assert(Array.isArray(tournament.china_key_players), `Invalid china_key_players on ${tournament.id}`);
    if (tournament.china_squad !== undefined) {
      assert(Array.isArray(tournament.china_squad), `Invalid china_squad on ${tournament.id}`);
    }
    if (tournament.regional_history !== undefined) {
      validateRegionalHistory(tournament.regional_history, tournament.id);
    }
    if (tournament.team_rosters !== undefined) {
      validateTeamRosters(tournament, playerIds);
    }
    if (tournament.comparison_rosters !== undefined) {
      assert(Array.isArray(tournament.comparison_rosters), `Invalid comparison_rosters on ${tournament.id}`);
      for (const roster of tournament.comparison_rosters) {
        const squadKey = `${roster.country}|${tournament.id}`;
        assert(!comparisonRosterMetadata.has(squadKey), `Duplicate comparison_rosters entry: ${squadKey}`);
        assert(
          allowedComparisonRosterStatuses.has(roster.status),
          `Invalid comparison roster status on ${squadKey}`
        );
        assert(Number.isInteger(roster.expected_count), `Invalid expected_count on ${squadKey}`);
        assert(/^https?:\/\//.test(roster.source_url), `Invalid comparison source_url on ${squadKey}`);
        assert(isIsoDate(roster.source_checked_at), `Invalid comparison source_checked_at on ${squadKey}`);
        assert(typeof roster.note === "string" && roster.note.length > 0, `Missing comparison note on ${squadKey}`);
        if (roster.status === "complete-final-registration") {
          assert(roster.expected_count === 23, `Complete comparison roster must expect 23 players: ${squadKey}`);
          assert(completeSquadExpectations.has(squadKey), `Unexpected complete comparison roster: ${squadKey}`);
        } else {
          assert(roster.expected_count === 0, `Not-applicable roster must expect zero players: ${squadKey}`);
          assert(notApplicableSquadExpectations.has(squadKey), `Unexpected not-applicable roster: ${squadKey}`);
        }
        comparisonRosterMetadata.set(squadKey, roster);
      }
    }
    if (tournament.comparison_roster_candidates !== undefined) {
      assert(
        tournament.id === "2034-cup-2026" &&
          tournament.archive_scope === "partial-comparison-candidate-audit",
        `Comparison candidates must use the partial 2034 Cup archive boundary: ${tournament.id}`
      );
      assert(
        Array.isArray(tournament.comparison_roster_candidates),
        `Invalid comparison_roster_candidates on ${tournament.id}`
      );
      for (const candidate of tournament.comparison_roster_candidates) {
        assert(
          expectedPartialComparisonCandidateIds.has(candidate.candidate_id) &&
            !comparisonCandidateMetadata.has(candidate.candidate_id),
          `Invalid or duplicate comparison candidate: ${candidate.candidate_id}`
        );
        assert(candidate.team_name && candidate.country_context, `Missing comparison candidate identity: ${candidate.candidate_id}`);
        assert(
          allowedComparisonCandidateEntityTypes.has(candidate.entity_type),
          `Invalid comparison candidate entity_type: ${candidate.candidate_id}`
        );
        assert(
          candidate.candidate_status === "partial-source-audit" &&
            candidate.complete_roster_available === false &&
            candidate.player_count === 0 &&
            candidate.national_team_claim === false,
          `Comparison candidate crosses the partial-roster boundary: ${candidate.candidate_id}`
        );
        assert(
          isIsoDate(candidate.source_checked_at) && typeof candidate.note === "string" && candidate.note.length > 0,
          `Invalid comparison candidate audit metadata: ${candidate.candidate_id}`
        );
        comparisonCandidateMetadata.set(candidate.candidate_id, candidate);
      }
    }
    validateTournamentArchiveVersioning(tournament);
    validateTournamentField(tournament);
    if (tournament.scouting_watch) {
      const seen = new Set();
      for (const entry of tournament.scouting_watch.players) {
        const key = `${entry.country}|${entry.name}`;
        assert(!seen.has(key), `Duplicate tournament scouting entry: ${key}`);
        seen.add(key);
        if (entry.player_id) {
          const player = dataset.players.find((item) => item.id === entry.player_id);
          assert(player && player.country === entry.country, `Invalid tournament scouting player reference: ${entry.player_id}`);
        }
      }
    }
    if (tournament.id === "fifa-world-cup-2030") {
      validateWorldCup2030(tournament);
    }
    if (tournament.id === "afc-u20-2025") {
      validateChinaU20PlayerStatistics(tournament, dataset.players);
    }
    if (tournament.id === "afc-u23-2026") {
      validateChinaU23PlayerStatistics(tournament, dataset.players);
    }
    if (tournament.id === "afc-u17-2026") {
      validateChinaU17RosterAudit(tournament);
    }
  }
  assert(
    [...completeSquadExpectations.keys()].every((key) => comparisonRosterMetadata.has(key)),
    "comparison_rosters metadata does not cover all 17 complete final-registration squads"
  );
  assert(
    [...notApplicableSquadExpectations].every((key) => comparisonRosterMetadata.has(key)),
    "comparison_rosters metadata does not cover both not-applicable Iran squads"
  );
  assert(comparisonRosterMetadata.size === 19, `Expected 19 comparison roster metadata entries, found ${comparisonRosterMetadata.size}`);
  assert(
    [...expectedPartialComparisonCandidateIds].every((candidateId) => comparisonCandidateMetadata.has(candidateId)) &&
      comparisonCandidateMetadata.size === expectedPartialComparisonCandidateIds.size,
    "2034 Cup partial comparison candidates are incomplete"
  );
  validateU20ArchiveCoverage(dataset.tournamentArchive);
  validateFocusArchiveConsistency(dataset.tournaments, dataset.tournamentArchive);
  validateScoutingWatchlist(dataset.scoutingWatchlist, dataset.players);

  if (dataset.chinaMenYouthCoaches !== null) {
    validateChinaMenYouthCoaches(dataset.chinaMenYouthCoaches);
  }

  if (dataset.chinaYouthDevelopmentCoaches !== null) {
    validateChinaYouthDevelopmentCoaches(dataset.chinaYouthDevelopmentCoaches);
  }

  validateFootballStories(dataset.footballStories, dataset);
  validateYouthTrainingDisputes(dataset.youthTrainingDisputes);

  if (dataset.china2026Milestones !== null) {
    validateChina2026Milestones(dataset.china2026Milestones, dataset);
  }

  if (dataset.bigFiveAsianCoaches !== null) {
    validateBigFiveAsianCoaches(dataset.bigFiveAsianCoaches);
  }

  if (dataset.asianCoaches !== null) {
    validateAsianCoaches(dataset.asianCoaches);
  }

  if (dataset.uefaYouthLeague !== null) {
    validateUefaYouthLeague(dataset.uefaYouthLeague, playerIds);
  }

  lifecycleIssues.push(...findStaleScheduledMatches(dataset, referenceDate));
  reportLifecycleIssues(lifecycleIssues, lifecycle);

  return dataset;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dataset = await validateData(undefined, {
    lifecycle: process.env.LIFECYCLE_CHECK === "warn" ? "warn" : "error"
  });
  console.log(
    `Validated ${dataset.players.length} players, ${dataset.tournaments.length} tournaments, ${dataset.projects.length} projects.`
  );
}
