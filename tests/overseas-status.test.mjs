import test from "node:test";
import assert from "node:assert/strict";
import {
  countOverseasStatuses,
  getChinaOverseasStatusErrors,
  hasForeignRegistration,
  OVERSEAS_STATUSES
} from "../scripts/lib/overseas-status.mjs";
import { loadDataset } from "../scripts/lib/data-loader.mjs";
import { inferOverseasBucket } from "../assets/overseas-registration.js";

test("counts every overseas status without mixing countries", () => {
  const players = OVERSEAS_STATUSES.map((overseas_status, index) => ({
    country: "China PR",
    overseas_status,
    registration_club: {
      name: `Club ${index}`,
      country: overseas_status === "active-registered" ? "Spain" : "China"
    }
  }));
  players.push({
    country: "Japan",
    overseas_status: "active-registered",
    registration_club: { name: "Brighton", country: "England" }
  });

  assert.deepEqual(countOverseasStatuses(players), {
    "active-registered": 1,
    "pending-effective": 1,
    "trial-watch": 1,
    returned: 1,
    "historical-only": 1
  });
});

test("normalizes country aliases when checking foreign registration", () => {
  assert.equal(hasForeignRegistration({ country: "IR Iran", registration_club: { country: "Iran" } }), false);
  assert.equal(hasForeignRegistration({ country: "Iran", registration_club: { name: "Free Agent", country: "Russia" } }), false);
  assert.equal(
    hasForeignRegistration({
      country: "China PR",
      registration_club: { country: "China" }
    }),
    false
  );
  assert.equal(
    hasForeignRegistration({
      country: "China PR",
      registration_club: { country: "France" }
    }),
    true
  );
});

test("classifies foreign registrations by region without defaulting to the Americas", () => {
  for (const [country, expected] of [
    ["Austria", "europe-other"], ["Russia", "europe-other"], ["Singapore", "asia-other"],
    ["United States", "americas-other"], ["Tahiti", "oceania-other"], ["Unmapped", "unknown"]
  ]) {
    assert.equal(inferOverseasBucket({ country: "Japan", registration_club: { country } }), expected, country);
  }
});

test("a big-five country, first-team status or national age band alone is not a top-flight registration", () => {
  const player = { country: "Qatar", age_band: "u17", registration_club: { country: "Spain" } };
  assert.equal(inferOverseasBucket(player, "unknown"), "unknown");
  assert.equal(inferOverseasBucket(player, "first-team"), "unknown");
  assert.equal(inferOverseasBucket(player, "u21-u23"), "big-five-youth");
  const verified = { ...player, overseas_bucket_override: "big-five" };
  assert.equal(inferOverseasBucket(verified, "first-team"), "big-five");
  assert.notEqual(inferOverseasBucket(verified, "unknown"), "big-five");
});

test("keeps the dated Calahorra and Hougang club evidence on the generated registrations", async () => {
  const { players } = await loadDataset();
  const calahorra = players.filter((player) => player.registration_club?.name === "Calahorra");
  assert.equal(calahorra.length, 3);
  for (const player of calahorra) assert.equal(inferOverseasBucket(player, "first-team"), "big-five-lower-tier");
  const hougang = players.find((player) => player.id === "th-parinya-nusong-2005");
  assert.equal(hougang.registration_club.country, "Singapore");
  assert.equal(hougang.training_pathway.at(-1).country, "Singapore");
  assert.equal(inferOverseasBucket(hougang), "asia-other");
});

test("rejects missing or inconsistent China overseas statuses", () => {
  const base = {
    country: "China PR",
    registration_club: { name: "Domestic FC", country: "China" },
    training_pathway: [],
    tournament_participation: []
  };

  assert.deepEqual(
    getChinaOverseasStatusErrors({
      ...base,
      registration_club: { name: "Foreign FC", country: "Spain" }
    }),
    ["foreign registration must be active-registered"]
  );
  assert.deepEqual(
    getChinaOverseasStatusErrors({ ...base, overseas_status: "active-registered" }),
    ["active-registered requires foreign registration"]
  );
  assert.deepEqual(
    getChinaOverseasStatusErrors({ ...base, overseas_status: "returned" }),
    ["returned requires a foreign training pathway"]
  );
  assert.deepEqual(
    getChinaOverseasStatusErrors({ ...base, overseas_status: "trial-watch" }),
    ["trial-watch requires a tracked record"]
  );
  assert.deepEqual(
    getChinaOverseasStatusErrors({ ...base, overseas_status: "pending-effective" }),
    ["pending-effective requires a pending-transfer record"]
  );
});

test("accepts returned, trial-watch, and pending-effective evidence", () => {
  const base = {
    country: "China PR",
    registration_club: { name: "Domestic FC", country: "China" },
    training_pathway: [],
    tournament_participation: []
  };

  assert.deepEqual(
    getChinaOverseasStatusErrors({
      ...base,
      overseas_status: "returned",
      training_pathway: [{ organization: "Foreign FC", country: "Spain" }]
    }),
    []
  );
  assert.deepEqual(
    getChinaOverseasStatusErrors({
      ...base,
      overseas_status: "trial-watch",
      tournament_participation: [{ squad_status: "tracked" }]
    }),
    []
  );
  assert.deepEqual(
    getChinaOverseasStatusErrors({
      ...base,
      overseas_status: "pending-effective",
      tournament_participation: [{ squad_status: "pending-transfer" }]
    }),
    []
  );
});

test("keeps the China overseas dataset at 14 active registrations and 7 returned players", async () => {
  const dataset = await loadDataset();
  assert.deepEqual(countOverseasStatuses(dataset.players), {
    "active-registered": 14,
    "pending-effective": 0,
    "trial-watch": 1,
    returned: 7,
    "historical-only": 0
  });
  const watched = dataset.players.filter((player) => player.overseas_status === "trial-watch");
  assert.deepEqual(
    watched.map((player) => player.id),
    ["cn-huang-zijie-2009"]
  );
});
