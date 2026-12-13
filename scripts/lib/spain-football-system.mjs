const allowedSpainContractTypes = new Set(["professional", "youth-formation", "unknown"]);
const allowedSpainAppearanceStatuses = new Set([
  "appeared",
  "registered-no-appearance",
  "contract-only",
  "observation"
]);
const allowedVerificationStatuses = new Set([
  "verified",
  "mixed-source",
  "provisional",
  "needs-review",
  "conflict",
  "stale",
  "rejected"
]);

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function isIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function validateLocalizedText(value, label) {
  assert(typeof value === "object" && value !== null, `Invalid localized text on ${label}`);
  assert(typeof value.zh === "string" && value.zh.length > 0, `Missing Chinese text on ${label}`);
  assert(typeof value.en === "string" && value.en.length > 0, `Missing English text on ${label}`);
}

export function validateSpainFootballSystem(payload, playerIds, featuredRecordIds) {
  assert(payload?.schema_version === 1, "Unsupported spain-football-system schema version");
  assert(isIsoDate(payload.checked_at), "Invalid spain-football-system checked_at");
  validateLocalizedText(payload.summary, "spain-football-system.summary");
  validateLocalizedText(payload.scope_note, "spain-football-system.scope_note");
  validateSpainDevelopmentDesign(payload.development_design);
  assert(Array.isArray(payload.pyramids) && payload.pyramids.length === 3, "Expected three Spain pyramids");
  assert(
    JSON.stringify(payload.pyramids.map((pyramid) => pyramid.id)) === JSON.stringify(["senior", "u19", "u16"]),
    "Spain pyramids must be senior, u19 and u16"
  );

  const layerIds = new Set();
  for (const pyramid of payload.pyramids) {
    validateLocalizedText(pyramid.name, `${pyramid.id}.name`);
    validateLocalizedText(pyramid.summary, `${pyramid.id}.summary`);
    assert(Array.isArray(pyramid.layers) && pyramid.layers.length > 0, `Missing layers on ${pyramid.id}`);
    for (const layer of pyramid.layers) {
      assert(!layerIds.has(layer.id), `Duplicate Spain layer id: ${layer.id}`);
      layerIds.add(layer.id);
      assert(Number.isInteger(layer.tier) && layer.tier >= 1, `Invalid tier on ${layer.id}`);
      validateLocalizedText(layer.name, `${layer.id}.name`);
      validateLocalizedText(layer.stable_structure, `${layer.id}.stable_structure`);
      assert(/^https?:\/\//.test(layer.source_url), `Invalid source URL on ${layer.id}`);
    }
  }

  const expectedLayerIds = [
    "laliga",
    "segunda",
    "primera-federacion",
    "segunda-division-b",
    "segunda-federacion",
    "tercera-division",
    "tercera-federacion",
    "regional-senior",
    "division-honor-juvenil",
    "liga-nacional-juvenil",
    "preferente-juvenil",
    "cadete-honor",
    "cadete-other",
    "club-academy-unspecified"
  ];
  assert(
    JSON.stringify([...layerIds]) === JSON.stringify(expectedLayerIds),
    "Spain layer ids drifted from the expected pyramid"
  );

  const contractTypeIds = new Set();
  for (const contractType of payload.contract_types ?? []) {
    assert(allowedSpainContractTypes.has(contractType.id), `Invalid Spain contract type: ${contractType.id}`);
    contractTypeIds.add(contractType.id);
    validateLocalizedText(contractType.label, `${contractType.id}.label`);
    validateLocalizedText(contractType.detail, `${contractType.id}.detail`);
  }
  assert(contractTypeIds.size === 3, "Expected three Spain contract types");

  const placementIds = new Set();
  const requiredPlayers = [
    "cn-li-hao-2004",
    "cn-yang-alex-2005",
    "cn-lyu-mengyang-2009",
    "cn-liu-kaiyuan-2010",
    "cn-du-yuezheng-2005"
  ];
  const requiredRecords = ["wu-lei-espanyol-2019", "zhang-chengdong-rayo-2015"];
  for (const placement of payload.placements ?? []) {
    assert(!placementIds.has(placement.id), `Duplicate Spain placement id: ${placement.id}`);
    placementIds.add(placement.id);
    assert(layerIds.has(placement.layer_id), `Unknown Spain layer on ${placement.id}`);
    assert(allowedSpainContractTypes.has(placement.contract_type), `Invalid contract type on ${placement.id}`);
    assert(
      allowedSpainAppearanceStatuses.has(placement.appearance_status),
      `Invalid appearance status on ${placement.id}`
    );
    assert(allowedVerificationStatuses.has(placement.verification_status), `Invalid verification on ${placement.id}`);
    assert(typeof placement.club === "string" && placement.club.length > 0, `Missing club on ${placement.id}`);
    assert(typeof placement.season === "string" && placement.season.length > 0, `Missing season on ${placement.id}`);
    validateLocalizedText(placement.note, `${placement.id}.note`);
    assert(
      Boolean(placement.player_id) || Boolean(placement.featured_record_id),
      `Spain placement ${placement.id} needs a player_id or featured_record_id`
    );
    if (placement.player_id) {
      assert(playerIds.has(placement.player_id), `Unknown player on Spain placement ${placement.id}`);
    }
    if (placement.featured_record_id) {
      assert(
        featuredRecordIds.has(placement.featured_record_id),
        `Unknown featured record on Spain placement ${placement.id}`
      );
    }
  }
  for (const playerId of requiredPlayers) {
    assert(
      payload.placements.some((placement) => placement.player_id === playerId),
      `Missing required Spain placement for ${playerId}`
    );
  }
  for (const recordId of requiredRecords) {
    assert(
      payload.placements.some((placement) => placement.featured_record_id === recordId),
      `Missing required Spain placement for ${recordId}`
    );
  }
  assert(
    payload.placements.some(
      (placement) => placement.player_id === "cn-yang-alex-2005" && placement.layer_id === "division-honor-juvenil"
    ),
    "Yang Xi must remain linked to División de Honor Juvenil"
  );
  assert(
    payload.placements.some(
      (placement) => placement.player_id === "cn-lyu-mengyang-2009" && placement.layer_id === "liga-nacional-juvenil"
    ),
    "Lyu Mengyang must remain linked to Liga Nacional Juvenil, not División de Honor"
  );
  assert(
    !payload.placements.some(
      (placement) => placement.player_id === "cn-lyu-mengyang-2009" && placement.layer_id === "laliga"
    ),
    "Lyu Mengyang must not be placed on LaLiga"
  );

  const u19Layers = new Set(["division-honor-juvenil", "liga-nacional-juvenil"]);
  assert(payload.u19_table?.rows?.length > 0, "Missing Spain U19 combined table");
  validateLocalizedText(payload.u19_table.note, "spain u19 table note");
  assert(payload.u19_table.note.zh.includes("起"), "U19 table note must explain unclosed appearance counts");
  const u19RowIds = new Set();
  const u19RowLayers = new Set();
  for (const row of payload.u19_table.rows) {
    assert(!u19RowIds.has(row.id), `Duplicate Spain U19 row ${row.id}`);
    u19RowIds.add(row.id);
    assert(u19Layers.has(row.layer_id), `Spain U19 row ${row.id} must stay in honour league or Liga Nacional`);
    u19RowLayers.add(row.layer_id);
    assert(typeof row.age === "string" && row.age.length > 0, `Missing age on ${row.id}`);
    assert(typeof row.season === "string" && row.season.length > 0, `Missing season on ${row.id}`);
    assert(typeof row.appearances === "string" && row.appearances.length > 0, `Missing appearances on ${row.id}`);
    validateLocalizedText(row.club, `${row.id}.club`);
    validateLocalizedText(row.goals, `${row.id}.goals`);
    assert(
      Boolean(row.player_id) || Boolean(row.featured_record_id),
      `Spain U19 row ${row.id} needs a player_id or featured_record_id`
    );
    if (row.player_id) assert(playerIds.has(row.player_id), `Unknown player on Spain U19 row ${row.id}`);
    if (row.featured_record_id) {
      assert(featuredRecordIds.has(row.featured_record_id), `Unknown featured record on Spain U19 row ${row.id}`);
    }
  }
  assert(u19RowLayers.size === 2, "Spain U19 table must combine honour league and Liga Nacional");
  assert(
    payload.u19_table.rows.some((row) => row.appearances.includes("起")) &&
      payload.u19_table.rows.some((row) => row.appearances.includes("–")),
    "Spain U19 table must keep an open floor and a range"
  );

  const census = payload.honor_census;
  assert(census && isIsoDate(census.checked_at), "Missing Spain honour census");
  assert(census.compiler === "Patrick海外君", "Spain honour census compiler changed");
  assert(census.verification_status === "needs-review", "Spain honour census must stay needs-review");
  validateLocalizedText(census.note, "spain honour census note");
  validateLocalizedText(census.sheet_footnote, "spain honour census footnote");
  assert(census.note.zh.includes("何文超") && census.note.zh.includes("张奥凯") && census.note.zh.includes("吕孟洋"), "Spain honour census note must keep the three boundary names");
  assert(Array.isArray(census.outside_sheet) && census.outside_sheet.length === 1, "Zhang Aokai must stay outside the honour sheet");
  assert(census.outside_sheet[0].local_name === "张奥凯", "The outside-sheet name must stay 张奥凯");
  const pathwayIds = new Set();
  const pathwayNames = new Map();
  for (const pathway of census.pathways ?? []) {
    assert(pathway.id && !pathwayIds.has(pathway.id), `Duplicate honour pathway ${pathway.id}`);
    pathwayIds.add(pathway.id);
    validateLocalizedText(pathway.label, `${pathway.id}.label`);
    assert(Array.isArray(pathway.local_names) && pathway.local_names.length > 0, `Missing names on ${pathway.id}`);
    pathwayNames.set(pathway.id, pathway.local_names);
  }
  assert(census.players?.length === 24, "Spain honour census must stay 24 names");
  const censusIds = new Set();
  const censusNames = [];
  for (const player of census.players) {
    assert(player.id && !censusIds.has(player.id), `Duplicate honour census id ${player.id}`);
    censusIds.add(player.id);
    assert(Number.isInteger(player.order) && player.order >= 1 && player.order <= 24, `Invalid honour census order on ${player.id}`);
    assert(player.local_name && player.name, `Missing honour census identity on ${player.id}`);
    censusNames.push(player.local_name);
    assert(pathwayIds.has(player.pathway_id), `Unknown pathway on ${player.id}`);
    assert(pathwayNames.get(player.pathway_id).includes(player.local_name), `Pathway names drifted for ${player.local_name}`);
    validateLocalizedText(player.debut_club, `${player.id}.debut_club`);
    assert(isIsoDate(player.debut_date), `Invalid debut date on ${player.id}`);
    for (const field of ["debut_age", "compiler_appearances", "compiler_goals", "compiler_age_label", "compiler_status"]) {
      assert(typeof player[field] === "string" && player[field].length > 0, `Missing ${field} on ${player.id}`);
    }
    assert(allowedVerificationStatuses.has(player.verification_status), `Invalid honour census verification on ${player.id}`);
    validateLocalizedText(player.note, `${player.id}.note`);
    assert(
      Boolean(player.player_id) || Boolean(player.featured_record_id) || player.verification_status === "needs-review",
      `Unlinked honour census row must stay needs-review: ${player.id}`
    );
    if (player.player_id) assert(playerIds.has(player.player_id), `Unknown player on honour census ${player.id}`);
    if (player.featured_record_id) {
      assert(featuredRecordIds.has(player.featured_record_id), `Unknown featured record on honour census ${player.id}`);
    }
  }
  assert(new Set(censusNames).size === 24, "Duplicate name in Spain honour census");
  assert(censusNames.includes("何文超") && !censusNames.includes("张奥凯") && !censusNames.includes("吕孟洋"), "Honour census name boundary drifted");
  assert(
    census.players.find((player) => player.local_name === "林良铭").verification_status === "conflict",
    "Lin Liangming's sheet total must stay in conflict with the open range"
  );
  assert(
    census.players.find((player) => player.local_name === "鲁耀辉").compiler_appearances === "20",
    "Lu Yaohui's sheet total is 20"
  );
  assert(
    census.players.find((player) => player.local_name === "韩丰璘").compiler_appearances === "8",
    "Han Fenglin's sheet total is 8"
  );

  for (const source of payload.source_links ?? []) {
    assert(source.label && /^https?:\/\//.test(source.url), "Invalid Spain system source");
    assert(isIsoDate(source.checked_at), "Invalid Spain system source date");
  }

  if (payload.u17_world_cup_2026 !== undefined) {
    validateSpainWorldCupSelection(payload.u17_world_cup_2026, playerIds);
  }
}

export function validateSpainDevelopmentDesign(block) {
  assert(isIsoDate(block?.checked_at), "Invalid Spain development design checked_at");
  for (const field of ["scope_note", "summary", "counterpoint", "format_analysis", "conclusion"]) {
    validateLocalizedText(block[field], `spain development design.${field}`);
  }

  assert(Array.isArray(block.sources) && block.sources.length > 0, "Missing Spain design sources");
  const sourceIds = new Set();
  for (const source of block.sources) {
    assert(typeof source.id === "string" && source.id.length > 0, "Missing Spain design source id");
    assert(!sourceIds.has(source.id), `Duplicate Spain design source: ${source.id}`);
    sourceIds.add(source.id);
    assert(/^https:\/\//.test(source.url), `Invalid Spain design source URL: ${source.id}`);
    assert(isIsoDate(source.checked_at), `Invalid Spain design source date: ${source.id}`);
    validateLocalizedText(source.label, `${source.id}.label`);
    validateLocalizedText(source.note, `${source.id}.note`);
  }
  function validateReferences(ids, label) {
    assert(Array.isArray(ids) && ids.length > 0, `Missing Spain design references on ${label}`);
    assert(new Set(ids).size === ids.length, `Duplicate Spain design references on ${label}`);
    for (const id of ids) {
      assert(sourceIds.has(id), `Unknown Spain design source ${id} on ${label}`);
    }
  }

  assert(Array.isArray(block.principles) && block.principles.length > 0, "Missing Spain development principles");
  const principleIds = new Set();
  for (const principle of block.principles) {
    assert(typeof principle.id === "string" && principle.id.length > 0, "Missing Spain principle id");
    assert(!principleIds.has(principle.id), `Duplicate Spain principle: ${principle.id}`);
    principleIds.add(principle.id);
    for (const field of ["title", "rule", "benefit", "risk"]) {
      validateLocalizedText(principle[field], `${principle.id}.${field}`);
    }
    validateReferences(principle.source_ids, principle.id);
  }

  const expectedCountries = new Set(["spain", "germany", "england", "france", "japan"]);
  assert(
    Array.isArray(block.comparisons) && block.comparisons.length === expectedCountries.size,
    "Expected five Spain design country comparisons"
  );
  const countryIds = new Set();
  for (const country of block.comparisons) {
    assert(expectedCountries.has(country.id), `Unknown Spain comparison country: ${country.id}`);
    assert(!countryIds.has(country.id), `Duplicate Spain comparison country: ${country.id}`);
    countryIds.add(country.id);
    for (const field of ["country", "formats", "competition", "youth", "reserves", "tradeoff"]) {
      validateLocalizedText(country[field], `${country.id}.${field}`);
    }
    validateReferences(country.format_source_ids, `${country.id}.formats`);
    validateReferences(country.pathway_source_ids, `${country.id}.pathways`);
  }
  assert(block.japan_pathway, "Missing Japan school pathway explanation");
  for (const field of ["boundary", "shared_competitions", "bridges", "assessment", "cohort_example"]) {
    validateLocalizedText(block.japan_pathway[field], `japan_pathway.${field}`);
  }
  validateReferences(block.japan_pathway.source_ids, "japan_pathway");
}

// Spain-registered China U17 players against the 2026 U17 World Cup camp list.
export function validateSpainWorldCupSelection(block, playerIds) {
  assert(isIsoDate(block?.checked_at), "Invalid Spain U17 World Cup block checked_at");
  validateLocalizedText(block.summary, "spain u17 world cup summary");
  assert(Array.isArray(block.rows) && block.rows.length > 0, "Missing Spain U17 World Cup rows");
  const seen = new Set();
  for (const row of block.rows) {
    assert(playerIds.has(row.player_id), `Unknown player on Spain U17 World Cup row ${row.player_id}`);
    assert(!seen.has(row.player_id), `Duplicate Spain U17 World Cup row ${row.player_id}`);
    seen.add(row.player_id);
    assert(typeof row.local_name === "string" && row.local_name.length > 0, `Missing name on ${row.player_id}`);
    validateLocalizedText(row.spain_club, `${row.player_id}.spain_club`);
    validateLocalizedText(row.afc_u17_2026, `${row.player_id}.afc_u17_2026`);
    validateLocalizedText(row.note, `${row.player_id}.note`);
    assert(typeof row.world_cup_camp === "boolean", `world_cup_camp must be true or false on ${row.player_id}`);
  }
  for (const [index, item] of (block.related ?? []).entries()) {
    validateLocalizedText(item, `spain u17 world cup related[${index}]`);
  }
  assert(Array.isArray(block.sources) && block.sources.length > 0, "Missing Spain U17 World Cup sources");
  for (const source of block.sources) {
    assert(source.label && /^https?:\/\//.test(source.url), "Invalid Spain U17 World Cup source");
  }
}
