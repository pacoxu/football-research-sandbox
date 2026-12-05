import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";
import { loadDataset } from "../scripts/lib/data-loader.mjs";

const targetIds = [
  "donglu-football-boys", "wanda-spain-plan", "genbao-football-base",
  "evergrande-football-school", "luneng-football-school",
  "olympic-stars-germany", "500-star-portugal", "qingdao-west-coast-academy"
];

const dossiers = JSON.parse(await fs.readFile(new URL("../data/raw/dossiers.json", import.meta.url), "utf8"));

test("records the girls' Surf Cup report without treating it as a verified roster", () => {
  const dossier = dossiers.find(({ id }) => id === "donglu-football-boys");
  const event = dossier.timeline.find(({ date }) => date === "2026-11-29");
  assert.match(event.detail, /1 比 1.*点球 5 比 3/);
  assert.match(event.detail, /并非中国国家队/);
  assert.match(event.detail, /官方技术报告.*待核对/);
  assert.ok(dossier.supporting_documents.some(({ path }) => path === "https://news.qq.com/rain/a/20261202A0C2HQ00"));
});

test("eight youth project dossiers use normalized people and roster memberships", () => {
  for (const id of targetIds) {
    const dossier = dossiers.find((item) => item.id === id);
    assert.equal(dossier.schema_version, 2, id);
    const personIds = new Set(dossier.people.map((person) => person.id));
    assert.equal(personIds.size, dossier.people.length, `${id} unique people`);
    for (const person of dossier.people) {
      assert.ok(person.current_status?.category);
      assert.match(person.current_status?.as_of, /^\d{4}-\d{2}-\d{2}$/);
      assert.match(person.current_status?.source_url, /^https?:\/\//);
    }
    for (const view of dossier.roster_views) {
      assert.equal(view.counting.listed_count, view.members.length);
      assert.equal(view.counting.unique_people_count, new Set(view.members.map((member) => member.person_id)).size);
      assert.equal(view.counting.verified_people_count, view.members.filter((member) => member.verification_status === "verified").length);
      assert.equal(view.counting.needs_review_count, view.members.filter((member) => member.verification_status === "needs-review").length);
      view.members.forEach((member) => assert.ok(personIds.has(member.person_id)));
    }
  }
});

test("known project roster contracts stay fixed", () => {
  const contracts = [
    ["donglu-football-boys", "2014-suzhou-selection-16", 16],
    ["donglu-football-boys", "2015-announced-squad-25", 25],
    ["donglu-football-boys", "2016-manuel-cup-12", 12],
    ["olympic-stars-germany", "departure-list-2004", 27]
  ];
  for (const [dossierId, viewId, expected] of contracts) {
    const view = dossiers.find((item) => item.id === dossierId).roster_views.find((item) => item.id === viewId);
    assert.equal(view.counting.reported_count, expected);
    assert.equal(view.members.length, expected);
    assert.equal(view.counting.completeness, "complete");
  }
  const star = dossiers.find((item) => item.id === "500-star-portugal");
  const launch = star.roster_views.find((item) => item.id === "official-launch-roster-24");
  assert.equal(launch.members.length, 24);
  assert.equal(launch.counting.reported_count, 24);
  assert.match(JSON.stringify(star.program_metrics), /24/);
  assert.match(JSON.stringify(star.program_metrics), /41/);
  const wanda = dossiers.find((item) => item.id === "wanda-spain-plan");
  assert.equal(wanda.roster_views.filter((item) => /^wanda-spain-cohort-/.test(item.id)).length, 7);
});

test("temporary event, partner, adjacent and prediction records are excluded from verified core", () => {
  for (const dossier of dossiers.filter((item) => targetIds.includes(item.id))) {
    const eligible = new Set(dossier.roster_views.flatMap((view) => view.members)
      .filter((member) => member.verification_status === "verified")
      .filter((member) => !["tournament-only", "partner-player", "project-adjacent", "prediction-only"].includes(member.relationship))
      .map((member) => member.person_id));
    assert.equal(dossier.headline_stats.verified_core_people, eligible.size, dossier.id);
  }
  const donglu = dossiers.find((item) => item.id === "donglu-football-boys");
  assert.equal(donglu.event_records.length, 15);
  assert.equal(donglu.program_metrics.length, 0);
  assert.equal(donglu.tournament_editions.length, 6);
  assert.equal(donglu.tournament_editions.at(-1).status, "completed");
  assert.ok(!donglu.people.some((person) => /Primary School|Dream Team|Chinese Football Boys/.test(person.local_name)));
});

test("Wanda cohorts separate approximate counts, conditional selection and unknown departures", () => {
  const wanda = dossiers.find((item) => item.id === "wanda-spain-plan");
  const cohorts = wanda.roster_views.filter((item) => /^wanda-spain-cohort-/.test(item.id));
  assert.deepEqual(cohorts.map((item) => [item.cohort, item.year]), [
    [1, 2012], [2, 2013], [3, 2014], [4, 2015], [5, 2016], [6, 2017], [7, 2018]
  ]);
  assert.deepEqual(cohorts.map((item) => item.counting.reported_count), [30, 30, 30, 30, 30, 20, null]);
  assert.equal(cohorts[4].counting.count_basis, "conditional-selection-quota");
  assert.equal(cohorts[5].counting.count_basis, "announced-selection");
  assert.equal(cohorts[6].counting.count_basis, "unknown");
  assert.equal(cohorts[6].counting.completeness, "partial");
  assert.equal(cohorts[6].members.length, 0);
  assert.ok(cohorts.flatMap((item) => item.members).every((member) => member.verification_status === "needs-review"));
  const selection = wanda.program_metrics.find((item) => item.id === "cohort-five-selection-2016");
  assert.equal(selection.value, 50);
  assert.deepEqual(selection.breakdown, {
    conditional_selection_quota: 30, reserves: 20, confirmed_departures: null
  });
  assert.equal(selection.verification_status, "verified");
});

test("Wanda historical aggregates retain dates and do not become verified player or season totals", () => {
  const wanda = dossiers.find((item) => item.id === "wanda-spain-plan");
  const metrics = new Map(wanda.program_metrics.map((item) => [item.id, item]));
  const total = metrics.get("reported-total-dispatched");
  assert.equal(total.value, 181);
  assert.deepEqual(total.birth_year_range, [1999, 2007]);
  const registration = metrics.get("domestic-registration-2025-start");
  assert.equal(registration.value, 74);
  assert.equal(registration.season, 2025);
  assert.equal(registration.metric_type, "league-registration-people");
  assert.deepEqual(registration.breakdown, {
    csl: 9, china_league_one: 15, china_league_two: 23, cmcl: 27
  });
  assert.equal(Object.values(registration.breakdown).reduce((sum, value) => sum + value, 0), 74);
  const appearances = wanda.program_metrics.filter((item) => item.metric_type === "senior-league-appearances");
  assert.deepEqual(appearances.map((item) => [item.person_id, item.value]), [
    ["wanda-spain-plan-黄嘉辉", 121], ["wanda-spain-plan-王振澳", 54], ["wanda-spain-plan-吕焯毅", 48]
  ]);
  for (const metric of [total, registration, ...appearances, metrics.get("senior-a-international-samples-2026-01")]) {
    assert.equal(metric.verification_status, "provisional");
    assert.equal(metric.as_of, "2026-01-14");
    assert.equal(metric.source_published_at, "2026-01-14");
    assert.equal(metric.source_checked_at, "2026-11-09");
    assert.equal(metric.source_url, "https://m.dongqiudi.com/article/5608603.html");
  }
  assert.ok(appearances.every((item) => !item.season && !item.competition_id && item.competition_name === "中超"));
  assert.deepEqual(metrics.get("senior-a-international-samples-2026-01").person_ids, [
    "wanda-spain-plan-黄嘉辉", "wanda-spain-plan-王振澳"
  ]);
  assert.equal(wanda.headline_stats.verified_core_people, 19);
  assert.equal(wanda.people.find((person) => person.local_name === "李昊").player_id, "cn-li-hao-2004");
  assert.ok(!wanda.people.some((person) => person.local_name === "王文轩"));
  assert.ok(wanda.people.every((person) => person.current_status.category === "needs-review"));
});

test("Wanda unknown count renders as a dash and Wang Wenxuan remains a documented identity lead", async () => {
  const [app, research] = await Promise.all([
    fs.readFile(new URL("../assets/app.js", import.meta.url), "utf8"),
    fs.readFile(new URL("../docs/research/issue-10-youth-project-rosters.md", import.meta.url), "utf8")
  ]);
  assert.match(app, /reported: counting\.reported_count \?\? "-"/);
  assert.match(research, /王文轩：用户指定纳入中甲研究范围，身份待核/);
});

test("2034 Cup editions preserve podiums, award conflicts and partial scorer coverage", () => {
  const donglu = dossiers.find((item) => item.id === "donglu-football-boys");
  const editions = donglu.tournament_editions;

  assert.deepEqual(editions.map((item) => item.edition), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(editions.map((item) => item.finals.teams), [64, 64, 88, 88, 120, 128]);
  assert.ok(editions.every((item) => item.status === "completed"));
  assert.ok(editions.every((item) => item.podium.champion && item.podium.runner_up && item.podium.third_place));
  assert.ok(editions.every((item) => item.podium.fourth_place));
  assert.ok(editions.every((item) => ["complete", "partial", "unavailable"].includes(item.coverage.status)));
  assert.ok(editions.every((item) => item.scorer_table && Array.isArray(item.scorer_table.rows)));
  assert.ok(editions.flatMap((item) => item.scorer_table.rows).every((row) => row.goals === null || row.goals > 0));
  assert.equal(editions[3].scorer_table.rows[0].evidence_status, "conflicted");
  assert.match(JSON.stringify(editions[0].awards), /邝兆镭/);
  assert.match(JSON.stringify(editions[1].awards), /詹景源/);
  assert.match(JSON.stringify(editions[2].awards), /唐华健/);
  assert.deepEqual(editions[2].scorer_table.rows.map((row) => row.rank), [1, 1]);
  assert.ok(editions[2].scorer_table.rows.every((row) => row.shared_rank));
  assert.match(JSON.stringify(editions[4].awards), /王子瑜/);
  assert.match(JSON.stringify(editions[4].awards), /王杍瑜/);
  assert.match(JSON.stringify(editions[2].international_participation), /台湾球队/);
  assert.match(JSON.stringify(editions[4].community_impact), /城市活动|圆融时代广场/);
  assert.match(JSON.stringify(editions[5].international_participation), /老挝、泰国、乌兹别克斯坦/);
  assert.equal(editions[5].as_of, "2026-08-01");
  assert.equal(editions[5].podium.champion, "亚洲明星联 ASIA FUTURE STARS");
  assert.equal(editions[5].podium.runner_up, "杭州足管");
  assert.equal(editions[5].podium.third_place, "中国足球小将红队");
  assert.equal(editions[5].podium.fourth_place, "青岛西海岸");
  assert.equal(editions[5].scorer_table.status, "partial");
  assert.equal(editions[5].scorer_table.rows[0].evidence_status, "provisional");
  assert.ok(editions.every((item) => item.sources.length > 0));
});

test("Qingdao West Coast keeps youth-team stats, first-team U21 usage and promotions separate", () => {
  const dossier = dossiers.find((item) => item.id === "qingdao-west-coast-academy");
  const snapshots = dossier.season_snapshots;

  assert.deepEqual(snapshots.map((item) => item.season), [2023, 2024, 2025, 2026]);
  assert.equal(snapshots[0].u21_team.record, null);
  assert.equal(snapshots[3].as_of, "2026-07-17");
  assert.ok(snapshots.every((item) => Array.isArray(item.u21_team.player_stats)));
  assert.ok(snapshots.every((item) => Array.isArray(item.first_team_u21_usage.rows)));
  assert.ok(snapshots.every((item) => Array.isArray(item.promotions)));

  for (const snapshot of snapshots) {
    const usagePeople = new Set(snapshot.first_team_u21_usage.rows.map((row) => row.person_id));
    for (const promotion of snapshot.promotions) {
      assert.equal(promotion.first_team_appearances, null);
      assert.ok(!usagePeople.has(promotion.person_id));
    }
  }

  const reusedPlayerIds = dossier.people.flatMap((person) => person.player_id ? [person.player_id] : []);
  assert.deepEqual(reusedPlayerIds.sort(), [
    "cn-li-hao-2004",
    "cn-mutalifu-yimingkari-2004",
    "cn-xu-bin-2004",
    "cn-yang-alex-2005"
  ]);
  assert.equal(snapshots[2].u21_team.player_stats[0].appearances, null);
  assert.equal(snapshots[2].first_team_u21_usage.rows[0].appearances, 29);
});

test("dossier UI resolves member refs and project cards expose detail links", async () => {
  const app = await fs.readFile(new URL("../assets/app.js", import.meta.url), "utf8");
  assert.match(app, /dossier\.people/);
  assert.match(app, /view\.members/);
  assert.match(app, /DOSSIER_MEMBER_RELATIONSHIP_LABELS/);
  assert.match(app, /dossier\.tournament_editions/);
  assert.match(app, /dossier-edition-ongoing/);
  assert.match(app, /item\.scorer_table/);
  assert.match(app, /renderDossierClubDevelopment/);
  assert.match(app, /dossier\.season_snapshots/);
  assert.match(app, /dossier\.metrics\.awards/);
  assert.match(app, /dossier\.html\?id=/);
});

test("Donglu dossier publishes an 86-person secondary profile index without inflating the main player library", async () => {
  const dataset = await loadDataset();
  const dossier = dossiers.find((item) => item.id === "donglu-football-boys");
  const profiles = dossier.external_player_profiles;
  const personIds = new Set(dossier.people.map((person) => person.id));
  const mainPlayerIds = new Set(dataset.players.map((player) => player.id));

  assert.equal(profiles.length, 86);
  assert.equal(dossier.people.length, 125);
  assert.equal(new Set(profiles.map((profile) => profile.id)).size, 86);
  assert.equal(new Set(profiles.map((profile) => profile.person_id)).size, 86);
  assert.equal(profiles.filter((profile) => profile.dossier_person_status === "existing").length, 47);
  assert.equal(profiles.filter((profile) => profile.dossier_person_status === "added").length, 39);
  assert.equal(profiles.filter((profile) => profile.player_id).length, 14);
  assert.ok(profiles.every((profile) => personIds.has(profile.person_id)));
  assert.ok(profiles.every((profile) => /^https:\/\/www\.xiaojiangfc\.com\/players\/[^/]+\/$/.test(profile.source_url)));
  assert.ok(profiles.every((profile) => profile.birth_year === null || /^\d{4}$/.test(profile.birth_year)));
  assert.ok(profiles.filter((profile) => profile.player_id).every((profile) => mainPlayerIds.has(profile.player_id)));

  const linkedIds = new Set(profiles.flatMap((profile) => profile.player_id ? [profile.player_id] : []));
  for (const player of dataset.players.filter((item) => linkedIds.has(item.id))) {
    assert.ok(
      player.external_links.some((link) => /^https:\/\/www\.xiaojiangfc\.com\/players\//.test(link.url)),
      `${player.id} missing xiaojiangfc profile link`
    );
  }
});

test("Li Haoyan's Barcelona Sub-15 goal stays a youth official debut, not a senior appearance", async () => {
  const overseas = JSON.parse(
    await fs.readFile(new URL("../data/raw/players/china-overseas-current.json", import.meta.url), "utf8")
  );
  const lyuPlayer = overseas.find((player) => player.id === "cn-lyu-mengyang-2009");
  const lyuHeadline = lyuPlayer.tournament_participation.find((entry) => entry.headline);
  assert.match(lyuHeadline.headline.zh, /青年B队/);
  assert.match(lyuHeadline.headline.zh, /不是成年 B 队/);
  assert.equal(lyuHeadline.goals, 1);

  const dossier = dossiers.find((item) => item.id === "donglu-football-boys");
  const person = dossier.people.find((item) => item.id === "donglu-football-boys-李昊炎");
  const profile = dossier.external_player_profiles.find((item) => item.id === "li-haoyan");
  const kuang = dossier.external_player_profiles.find((item) => item.id === "kuang-zhaolei");

  assert.equal(person.current_status.category, "youth-development");
  assert.equal(person.current_status.organization, "FC Barcelona Sub-15");
  assert.equal(person.current_status.as_of, "2026-10-14");
  assert.match(person.current_status.notes, /3-0/);
  assert.match(person.current_status.notes, /正式比赛首球/);
  assert.match(person.current_status.notes, /热身赛/);
  assert.match(person.current_status.notes, /Infantil S14/);
  assert.equal(profile.summary, null);
  assert.match(profile.milestone.zh, /正式比赛首球/);
  assert.match(profile.milestone.zh, /不是西甲/);
  assert.match(profile.representative_experience, /正式比赛首球/);
  const lyu = dossier.people.find((item) => item.id === "donglu-football-boys-吕孟洋");
  const lyuProfile = dossier.external_player_profiles.find((item) => item.id === "lv-mengyang");
  assert.match(lyu.current_status.notes, /青年B队正式比赛首球/);
  assert.match(lyu.current_status.notes, /不是成年 B 队/);
  assert.match(lyuProfile.milestone.zh, /3-1 圣库加特/);
  assert.match(lyuProfile.representative_experience, /青年B队正式比赛首球/);
  assert.equal(kuang.summary, null);
  assert.equal(kuang.conflicts[0].field, "summary");
  assert.match(kuang.conflicts[0].site_value, /未进入巴萨青训/);
});

test("Zhang Lintong conflict remains explicit and does not overwrite the main birth date", async () => {
  const dataset = await loadDataset();
  const dossier = dossiers.find((item) => item.id === "donglu-football-boys");
  const profile = dossier.external_player_profiles.find((item) => item.id === "zhang-lintong");
  const player = dataset.players.find((item) => item.id === "cn-zhang-lindong-2010");

  assert.equal(profile.birth_year, "2009");
  assert.deepEqual(
    profile.conflicts.map((conflict) => [conflict.field, conflict.external_value, conflict.site_value]),
    [["birth_year", "2009", "2010"]]
  );
  assert.equal(player.birth_date, "2010-02-25");
});

test("dossier profile directory and detail route expose filters, source boundaries and main-player links", async () => {
  const [app, dossierPage, profilePage] = await Promise.all([
    fs.readFile(new URL("../assets/app.js", import.meta.url), "utf8"),
    fs.readFile(new URL("../dossier.html", import.meta.url), "utf8"),
    fs.readFile(new URL("../dossier-player.html", import.meta.url), "utf8")
  ]);

  assert.match(dossierPage, /id="dossierExternalProfileFilters"/);
  assert.match(dossierPage, /id="dossierExternalProfiles"/);
  assert.match(dossierPage, /id="dossierClubDevelopment"/);
  assert.match(profilePage, /data-page="dossier-player-detail"/);
  assert.match(profilePage, /id="dossierPlayerEvidence"/);
  assert.match(app, /renderDossierExternalProfiles/);
  assert.match(app, /renderDossierPlayerDetailPage/);
  assert.match(app, /buildDossierPlayerDetailUrl/);
  assert.match(app, /profile\.conflicts/);
  assert.match(app, /hero-milestone/);
  assert.match(app, /collectPlayerMilestones/);
  assert.match(app, /linkedProjectProfile/);
});
