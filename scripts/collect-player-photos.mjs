#!/usr/bin/env node
// Collects freely licensed player portraits from Wikimedia Commons via Wikidata (P18).
// Only Wikidata items that match a site record by Transfermarkt ID, exact birth date or
// corroborating club/multi-script name evidence are accepted; ambiguous names are skipped.
// Usage: node scripts/collect-player-photos.mjs [--dry-run] [--refresh]
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUTPUT = path.join(ROOT, "data/raw/player-photos.json");
const PHOTO_DIR = path.join(ROOT, "assets/photos");
const THUMB_WIDTH = 250;
const USER_AGENT = "football-research-sandbox/1.0 (https://github.com/pacoxu/football-research-sandbox; player photo attribution collector)";
const SPARQL_ENDPOINT = "https://query.wikidata.org/sparql";
const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
const FOOTBALLER = "Q937857";
const FREE_LICENSE = /^(cc[ -]by(-sa)?|cc0|cc-zero|public domain|pd\b|pd-|attribution|no restrictions)/i;
const args = new Set(process.argv.slice(2));
const DRY_RUN = args.has("--dry-run");
const REFRESH = args.has("--refresh");
const CHECKED_AT = new Date().toISOString().slice(0, 10);

const COUNTRY_QIDS = {
  "China PR": ["Q148"], China: ["Q148"], "Hong Kong, China": ["Q148", "Q8646"],
  Japan: ["Q17"], "Korea Republic": ["Q884"], "Korea DPR": ["Q423"], "DPR Korea": ["Q423"],
  Australia: ["Q408"], "IR Iran": ["Q794"], Iran: ["Q794"], Qatar: ["Q846"], "Saudi Arabia": ["Q851"],
  Thailand: ["Q869"], Uzbekistan: ["Q265"], Spain: ["Q29"], England: ["Q145", "Q21"], France: ["Q142"],
  Germany: ["Q183"], Italy: ["Q38"], Netherlands: ["Q55", "Q29999"], Portugal: ["Q45"], Brazil: ["Q155"],
  Belgium: ["Q31"], Croatia: ["Q224"], Serbia: ["Q403"], Morocco: ["Q1028"], Senegal: ["Q1041"],
  Sweden: ["Q34"], Norway: ["Q20"], Denmark: ["Q35"], Switzerland: ["Q39"], Austria: ["Q40"],
  Argentina: ["Q414"], Uruguay: ["Q77"], Colombia: ["Q739"], Ecuador: ["Q736"], Venezuela: ["Q717"],
  "United States": ["Q30"], USA: ["Q30"], Canada: ["Q16"], Mexico: ["Q96"], Turkey: ["Q43"],
  Poland: ["Q36"], Greece: ["Q41"], Philippines: ["Q928"], Indonesia: ["Q252"], Malaysia: ["Q833"],
  Singapore: ["Q334"], Vietnam: ["Q881"], Scotland: ["Q145", "Q22"], Wales: ["Q145", "Q25"]
};
const NATIVE_LANG = {
  Japan: ["ja"], "Korea Republic": ["ko"], "Korea DPR": ["ko"], "China PR": ["zh", "zh-hans", "zh-cn"],
  China: ["zh", "zh-hans", "zh-cn"], Thailand: ["th"], "IR Iran": ["fa"], Iran: ["fa"], Qatar: ["ar"],
  "Saudi Arabia": ["ar"], Uzbekistan: ["uz"]
};
const LATIN_LANGS = ["en", "mul"];
const CJK_LANGS = ["zh", "zh-hans", "zh-cn", "ja"];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const readJson = async (relative) => JSON.parse(await fs.readFile(path.join(ROOT, relative), "utf8"));
const chunk = (items, size) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, i * size + size));
const hasCjk = (value) => /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(value);
const scriptOf = (value) => (/[\uac00-\ud7af]/.test(value) ? "hangul" : /[\u3040-\u30ff]/.test(value) ? "kana" : hasCjk(value) ? "han" : /[a-z]/i.test(value) ? "latin" : "other");

async function fetchWithRetry(url, options = {}, attempt = 1) {
  const response = await fetch(url, { ...options, headers: { "User-Agent": USER_AGENT, ...(options.headers ?? {}) } });
  if ((response.status === 429 || response.status >= 500) && attempt < 5) {
    const wait = Number(response.headers.get("retry-after")) * 1000 || attempt * 4000;
    await sleep(wait);
    return fetchWithRetry(url, options, attempt + 1);
  }
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText} for ${url.slice(0, 160)}`);
  }
  return response;
}

async function sparql(query) {
  const response = await fetchWithRetry(SPARQL_ENDPOINT, {
    method: "POST",
    headers: { Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ query }).toString()
  });
  await sleep(600);
  return (await response.json()).results.bindings;
}

const qidOf = (uri) => uri.split("/").pop();
const literal = (text, lang) => `${JSON.stringify(text)}@${lang}`;

function extractTransfermarktIds(record) {
  const ids = new Set();
  for (const match of JSON.stringify(record).matchAll(/transfermarkt\.[a-z.]+\/[^"]*?\/spieler\/(\d+)/g)) {
    ids.add(match[1]);
  }
  if (record?.transfermarkt?.player_id) {
    ids.add(String(record.transfermarkt.player_id));
  }
  return ids.size === 1 ? [...ids][0] : null;
}

function addName(names, text, langs) {
  const value = String(text ?? "").trim();
  if (!value || value.length < 2 || /^\d+$/.test(value)) {
    return;
  }
  const variants = new Set([value]);
  if (hasCjk(value)) {
    variants.add(value.replace(/[\s·・]/g, ""));
  }
  for (const variant of variants) {
    const resolvedLangs = langs ?? (hasCjk(variant) ? CJK_LANGS : LATIN_LANGS);
    names.push({ text: variant, langs: resolvedLangs });
  }
}

function splitClubs(value) {
  return String(value ?? "").split(/\s*[/／、,]\s*/).map((item) => item.trim()).filter((item) => item.length >= 3);
}

async function collectEntities() {
  const entities = [];
  const add = (entity) => {
    if (entity.names.length > 0) {
      entities.push(entity);
    }
  };

  const players = await readJson("data/site/players.json");
  for (const player of players) {
    const names = [];
    const nativeLangs = NATIVE_LANG[player.country];
    addName(names, player.names?.en ?? player.name);
    addName(names, player.names?.zh, hasCjk(player.names?.zh ?? "") ? ["zh", "zh-hans", "zh-cn"] : undefined);
    addName(names, player.names?.native, hasCjk(player.names?.native ?? "") || !/[a-z]/i.test(player.names?.native ?? "") ? nativeLangs : undefined);
    addName(names, player.names?.ja, ["ja"]);
    addName(names, player.names?.ko, ["ko"]);
    addName(names, player.local_name);
    add({
      key: `player:${player.id}`,
      names,
      birthDate: player.birth_date,
      tmId: extractTransfermarktIds(player.external_links ?? []),
      countries: [player.country],
      clubs: [player.registration_club?.name, ...(player.training_pathway ?? []).map((step) => step.organization)].flatMap(splitClubs)
    });
  }

  const europe = await readJson("data/raw/europe-top-leagues-japan-korea.json");
  for (const player of europe.players ?? []) {
    const names = [];
    addName(names, player.name?.en);
    addName(names, player.name?.zh, ["zh", "zh-hans", "zh-cn"]);
    addName(names, player.name?.native, NATIVE_LANG[player.country]);
    add({ key: `europe:${player.id}`, names, countries: [player.country], clubs: splitClubs(player.club) });
  }

  const u19 = await readJson("data/site/big-five-u19-appearances.json");
  for (const player of u19.players ?? []) {
    const names = [];
    addName(names, player.name);
    add({
      key: `u19:${player.id}`,
      names,
      birthDate: player.birth_date && player.birth_date_source !== "year-only" ? player.birth_date : null,
      tmId: extractTransfermarktIds({ url: player.birth_date_source_url ?? "" }),
      countries: [player.nationality],
      clubs: splitClubs(player.club)
    });
  }

  const history = await readJson("data/raw/overseas-history.json");
  for (const country of history.countries ?? []) {
    for (const record of [...(country.featured_records ?? []), ...(Array.isArray(country.historical_trial_records) ? country.historical_trial_records : [])]) {
      const names = [];
      addName(names, record.name);
      addName(names, record.local_name);
      add({
        key: `history:${record.id}`,
        names,
        tmId: extractTransfermarktIds(record),
        countries: [country.country],
        clubs: splitClubs(record.club)
      });
    }
    for (const profile of country.naturalized_players?.profiles ?? []) {
      const names = [];
      addName(names, profile.name);
      addName(names, profile.china_name, ["zh", "zh-hans", "zh-cn"]);
      for (const former of profile.former_registration_names ?? []) {
        addName(names, former);
      }
      add({
        key: `naturalized:${profile.id}`,
        names,
        tmId: extractTransfermarktIds(profile),
        countries: [country.country, profile.birth_country],
        clubs: (profile.career_segments ?? []).flatMap((segment) => segment.clubs ?? []).flatMap(splitClubs)
      });
    }
  }
  for (const entry of history.market_value_peak_ranking?.entries ?? []) {
    const names = [];
    addName(names, entry.name);
    addName(names, entry.local_name);
    add({
      key: `mvp:${entry.id}`,
      names,
      tmId: entry.transfermarkt?.player_id ? String(entry.transfermarkt.player_id) : null,
      countries: [entry.country],
      clubs: splitClubs(entry.peak?.club)
    });
  }
  for (const profile of history.chinese_heritage_players?.profiles ?? []) {
    const names = [];
    addName(names, profile.name);
    addName(names, profile.local_name, ["zh", "zh-hans", "zh-cn"]);
    add({
      key: `heritage:${profile.id}`,
      names,
      tmId: extractTransfermarktIds(profile),
      countries: [profile.represented_team],
      clubs: []
    });
  }

  const dossiers = await readJson("data/raw/dossiers.json");
  for (const dossier of dossiers) {
    for (const person of dossier.people ?? []) {
      const names = [];
      addName(names, person.name);
      addName(names, person.local_name, ["zh", "zh-hans", "zh-cn"]);
      add({
        key: `dossier:${person.id}`,
        names,
        tmId: extractTransfermarktIds(person),
        countries: ["China PR"],
        clubs: splitClubs(person.current_status?.organization)
      });
    }
  }
  return entities;
}

async function lookupByTransfermarkt(ids) {
  const result = new Map();
  for (const batch of chunk([...ids], 200)) {
    const rows = await sparql(`SELECT ?item ?tm WHERE { VALUES ?tm { ${batch.map((id) => JSON.stringify(id)).join(" ")} } ?item wdt:P2446 ?tm . }`);
    for (const row of rows) {
      result.set(row.tm.value, [...(result.get(row.tm.value) ?? []), qidOf(row.item.value)]);
    }
    process.stdout.write(".");
  }
  return result;
}

async function lookupByLabel(entities) {
  const literals = new Map();
  for (const entity of entities) {
    for (const name of entity.names) {
      for (const lang of name.langs) {
        literals.set(literal(name.text, lang), { text: name.text, lang });
      }
    }
  }
  const byText = new Map();
  for (const batch of chunk([...literals.keys()], 120)) {
    const rows = await sparql(`SELECT DISTINCT ?item ?label WHERE {
      VALUES ?label { ${batch.join(" ")} }
      { ?item rdfs:label ?label } UNION { ?item skos:altLabel ?label }
      ?item wdt:P106 wd:${FOOTBALLER} .
    }`);
    for (const row of rows) {
      const text = row.label.value;
      const set = byText.get(text) ?? new Set();
      set.add(qidOf(row.item.value));
      byText.set(text, set);
    }
    process.stdout.write(".");
  }
  return byText;
}

async function fetchDetails(qids) {
  const details = new Map();
  const ensure = (qid) => {
    if (!details.has(qid)) {
      details.set(qid, { births: new Set(), images: [], tm: new Set(), countries: new Set(), teams: [] });
    }
    return details.get(qid);
  };
  for (const batch of chunk([...qids], 150)) {
    const values = batch.map((qid) => `wd:${qid}`).join(" ");
    const rows = await sparql(`SELECT ?item ?birth ?img ?tm ?cit ?sport WHERE {
      VALUES ?item { ${values} }
      OPTIONAL { ?item wdt:P569 ?birth }
      OPTIONAL { ?item wdt:P18 ?img }
      OPTIONAL { ?item wdt:P2446 ?tm }
      OPTIONAL { ?item wdt:P27 ?cit }
      OPTIONAL { ?item wdt:P1532 ?sport }
    }`);
    for (const row of rows) {
      const entry = ensure(qidOf(row.item.value));
      if (row.birth) entry.births.add(row.birth.value.slice(0, 10));
      if (row.img) {
        const file = decodeURIComponent(row.img.value.split("/Special:FilePath/").pop()).replace(/_/g, " ");
        if (!entry.images.includes(file)) entry.images.push(file);
      }
      if (row.tm) entry.tm.add(row.tm.value);
      if (row.cit) entry.countries.add(qidOf(row.cit.value));
      if (row.sport) entry.countries.add(qidOf(row.sport.value));
    }
    const teamRows = await sparql(`SELECT ?item ?label WHERE {
      VALUES ?item { ${values} }
      ?item wdt:P54 ?team .
      ?team rdfs:label ?label .
      FILTER(LANG(?label) IN ("en", "zh", "zh-hans", "ja", "ko", "mul"))
    }`);
    for (const row of teamRows) {
      ensure(qidOf(row.item.value)).teams.push(row.label.value);
    }
    process.stdout.write(".");
  }
  return details;
}

const normalizeClub = (value) => String(value ?? "")
  .normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/\b(f\.?c\.?|c\.?f\.?|a\.?f\.?c\.?|s\.?c\.?|club|football|futbol|calcio|youth|u-?\d+|ii|b)\b/g, " ")
  .replace(/足球俱乐部|俱乐部|青训|梯队|队/g, "")
  .replace(/[^a-z0-9\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]+/g, " ").trim();

function clubMatches(entityClubs, teams) {
  const ours = entityClubs.map(normalizeClub).filter((value) => value.length >= 4);
  const theirs = teams.map(normalizeClub).filter((value) => value.length >= 4);
  return ours.some((club) => theirs.some((team) => team === club || team.includes(club) || club.includes(team)));
}

function countryMatches(entity, detail) {
  const expected = entity.countries.flatMap((country) => COUNTRY_QIDS[country] ?? []);
  return expected.length > 0 && expected.some((qid) => detail.countries.has(qid));
}

function resolveEntity(entity, tmLookup, labelLookup, details) {
  if (entity.tmId) {
    const byTm = tmLookup.get(entity.tmId) ?? [];
    if (byTm.length === 1) {
      return { qid: byTm[0], method: "transfermarkt-id" };
    }
  }
  const matchedScripts = new Map();
  for (const name of entity.names) {
    for (const qid of labelLookup.get(name.text) ?? []) {
      const scripts = matchedScripts.get(qid) ?? new Set();
      scripts.add(scriptOf(name.text));
      matchedScripts.set(qid, scripts);
    }
  }
  let candidates = [...matchedScripts.keys()].filter((qid) => details.has(qid));
  candidates = candidates.filter((qid) => !(entity.tmId && details.get(qid).tm.size > 0 && !details.get(qid).tm.has(entity.tmId)));
  if (candidates.length === 0) {
    return null;
  }
  if (entity.birthDate) {
    const exact = candidates.filter((qid) => details.get(qid).births.has(entity.birthDate));
    return exact.length === 1 ? { qid: exact[0], method: "name-and-birth-date" } : null;
  }
  const withCountry = candidates.filter((qid) => countryMatches(entity, details.get(qid)));
  const withClub = withCountry.filter((qid) => clubMatches(entity.clubs, details.get(qid).teams));
  if (withClub.length === 1) {
    return { qid: withClub[0], method: "name-country-and-club" };
  }
  if (withClub.length === 0 && withCountry.length === 1 && candidates.length === 1 && (matchedScripts.get(withCountry[0])?.size ?? 0) >= 2) {
    return { qid: withCountry[0], method: "multi-script-name-and-country" };
  }
  return null;
}

const stripHtml = (value) => String(value ?? "")
  .replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "")
  .replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ")
  .replace(/\s+/g, " ").trim();

async function fetchCommonsInfo(files) {
  const info = new Map();
  for (const batch of chunk([...files], 40)) {
    const url = `${COMMONS_API}?${new URLSearchParams({
      action: "query", format: "json", formatversion: "2", prop: "imageinfo",
      iiprop: "url|extmetadata|mime|size", iiurlwidth: String(THUMB_WIDTH),
      titles: batch.map((file) => `File:${file}`).join("|")
    })}`;
    const data = await (await fetchWithRetry(url)).json();
    const normalized = new Map((data.query?.normalized ?? []).map((entry) => [entry.to, entry.from]));
    for (const page of data.query?.pages ?? []) {
      const image = page.imageinfo?.[0];
      if (!image) continue;
      const meta = image.extmetadata ?? {};
      const original = (normalized.get(page.title) ?? page.title).replace(/^File:/, "");
      info.set(original, {
        title: page.title,
        descriptionUrl: image.descriptionurl,
        thumbUrl: image.thumburl,
        thumbWidth: image.thumbwidth,
        thumbHeight: image.thumbheight,
        mime: image.mime,
        license: stripHtml(meta.LicenseShortName?.value),
        licenseUrl: stripHtml(meta.LicenseUrl?.value),
        author: stripHtml(meta.Artist?.value) || stripHtml(meta.Credit?.value),
        restrictions: stripHtml(meta.Restrictions?.value),
        nonFree: meta.NonFree?.value === "true"
      });
    }
    await sleep(400);
    process.stdout.write(".");
  }
  return info;
}

async function downloadThumb(url, destination) {
  try {
    await fs.access(destination);
    if (!REFRESH) return;
  } catch {}
  const response = await fetchWithRetry(url);
  await fs.writeFile(destination, Buffer.from(await response.arrayBuffer()));
  await sleep(250);
}

async function main() {
  const entities = await collectEntities();
  console.log(`Entities: ${entities.length}`);
  const tmIds = new Set(entities.map((entity) => entity.tmId).filter(Boolean));
  process.stdout.write(`Transfermarkt lookups (${tmIds.size})`);
  const tmLookup = await lookupByTransfermarkt(tmIds);
  console.log(` ${tmLookup.size} matched`);
  process.stdout.write("Label lookups");
  const labelLookup = await lookupByLabel(entities);
  console.log(` ${labelLookup.size} labels matched`);
  const qids = new Set([...tmLookup.values()].flat());
  for (const set of labelLookup.values()) for (const qid of set) qids.add(qid);
  process.stdout.write(`Details (${qids.size})`);
  const details = await fetchDetails(qids);
  console.log("");

  const byQid = new Map();
  const methods = {};
  for (const entity of entities) {
    const resolved = resolveEntity(entity, tmLookup, labelLookup, details);
    if (!resolved) continue;
    const detail = details.get(resolved.qid);
    if (!detail?.images.length) continue;
    methods[resolved.method] = (methods[resolved.method] ?? 0) + 1;
    const record = byQid.get(resolved.qid) ?? {
      qid: resolved.qid,
      file: detail.images[0],
      subject: [...new Set(entity.names.map((name) => name.text))].slice(0, 2).join(" / "),
      methods: new Set(),
      keys: []
    };
    record.methods.add(resolved.method);
    record.keys.push(entity.key);
    record.review = [...(record.review ?? []), { key: entity.key, names: entity.names.map((name) => name.text), birth: entity.birthDate ?? null, clubs: entity.clubs.slice(0, 3), method: resolved.method, births: [...detail.births], file: detail.images[0] }];
    byQid.set(resolved.qid, record);
  }
  if (process.env.PHOTO_REVIEW_FILE) {
    await fs.writeFile(process.env.PHOTO_REVIEW_FILE, JSON.stringify([...byQid.values()].map((record) => ({ qid: record.qid, review: record.review })), null, 1));
  }
  console.log(`Matched entities with images: ${Object.values(methods).reduce((a, b) => a + b, 0)}`, methods);

  process.stdout.write("Commons metadata");
  const commons = await fetchCommonsInfo(new Set([...byQid.values()].map((record) => record.file)));
  console.log("");

  await fs.mkdir(PHOTO_DIR, { recursive: true });
  const photos = [];
  const rejected = [];
  for (const record of [...byQid.values()].sort((a, b) => a.qid.localeCompare(b.qid, "en", { numeric: true }))) {
    const meta = commons.get(record.file);
    if (!meta?.thumbUrl || meta.nonFree || !FREE_LICENSE.test(meta.license) || !/^image\/(jpeg|png|webp)$/.test(meta.mime)) {
      rejected.push({ qid: record.qid, file: record.file, license: meta?.license ?? "missing" });
      continue;
    }
    const extension = meta.mime === "image/png" ? "png" : meta.mime === "image/webp" ? "webp" : "jpg";
    const src = `assets/photos/${record.qid}.${extension}`;
    if (!DRY_RUN) {
      await downloadThumb(meta.thumbUrl, path.join(ROOT, src));
    }
    photos.push({
      wikidata: record.qid,
      subject: record.subject,
      commons_file: meta.title,
      commons_url: meta.descriptionUrl,
      src,
      width: meta.thumbWidth,
      height: meta.thumbHeight,
      author: meta.author || "Unknown author",
      license: meta.license,
      ...(meta.licenseUrl ? { license_url: meta.licenseUrl } : {}),
      match_methods: [...record.methods].sort(),
      entity_keys: [...new Set(record.keys)].sort()
    });
  }
  console.log(`Accepted photos: ${photos.length}; rejected (license/format): ${rejected.length}`);
  for (const item of rejected) console.log(`  rejected ${item.qid} ${item.file} [${item.license}]`);

  const output = {
    schema_version: 1,
    checked_at: CHECKED_AT,
    source: "Wikidata P18 → Wikimedia Commons",
    scope_note: {
      zh: "仅收录 Wikimedia Commons 上可自由使用（CC BY / CC BY-SA / CC0 / 公有领域）的球员照片；身份须经 Transfermarkt ID、出生日期或俱乐部/多文字姓名交叉确认。缩略图保存在本站以便国内访问，作者与许可证随图标注。无自由授权照片的球员显示姓名缩写占位。",
      en: "Only freely licensed (CC BY, CC BY-SA, CC0 or public domain) Wikimedia Commons portraits are included, and identity must be confirmed by Transfermarkt ID, birth date or club/multi-script name evidence. Thumbnails are hosted locally for mainland access and keep author and licence attribution. Players without a free image show an initials placeholder."
    },
    photos
  };
  if (!DRY_RUN) {
    await fs.writeFile(OUTPUT, `${JSON.stringify(output, null, 2)}\n`);
    const keep = new Set(photos.map((photo) => path.basename(photo.src)));
    for (const file of await fs.readdir(PHOTO_DIR)) {
      if (!keep.has(file)) await fs.rm(path.join(PHOTO_DIR, file));
    }
  }
  console.log(`Entity keys covered: ${photos.reduce((sum, photo) => sum + photo.entity_keys.length, 0)}`);
}

await main();
