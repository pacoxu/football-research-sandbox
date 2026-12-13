const aliases = new Map([
  ["china pr", "china"], ["people's republic of china", "china"],
  ["korea republic", "south korea"], ["republic of korea", "south korea"],
  ["ir iran", "iran"], ["hong kong, china", "hong kong"], ["usa", "united states"]
]);

export function normalizeCountry(value) {
  const key = String(value ?? "").trim().toLowerCase();
  return aliases.get(key) ?? key;
}

export function hasForeignRegistration(player) {
  const home = normalizeCountry(player?.country);
  const club = normalizeCountry(player?.registration_club?.country);
  return Boolean(home && club && home !== club && !/^free agent$/i.test(player.registration_club.name?.trim()));
}

export const OVERSEAS_REVIEW_WINDOW_DAYS = 365;
const DAY_MS = 86_400_000;
const isIsoDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ""));

export function isActiveOverseasRecord(record) {
  return record?.active_abroad === true;
}

// Date on which the player's club was last confirmed. Tournament snapshots are only as fresh as the tournament.
export function getRegistrationCheckedAt(player) {
  const club = player?.registration_club;
  if (club?.status === "tournament-snapshot") return isIsoDate(club.as_of) ? club.as_of : null;
  const layerDate = (player?.source_layers ?? [])
    .filter((layer) => (layer.fields ?? []).includes("registration_club") && isIsoDate(layer.checked_at))
    .map((layer) => layer.checked_at)
    .sort()
    .at(-1);
  return layerDate ?? (isIsoDate(player?.verification?.last_checked) ? player.verification.last_checked : null);
}

export function getOverseasRecordCheckedAt(record) {
  return isIsoDate(record?.verification?.last_checked) ? record.verification.last_checked : null;
}

export function isOverseasCheckStale(checkedAt, referenceDate, windowDays = OVERSEAS_REVIEW_WINDOW_DAYS) {
  const reference = String(referenceDate ?? "").slice(0, 10);
  if (!isIsoDate(checkedAt) || !isIsoDate(reference)) return true;
  return (Date.parse(`${reference}T00:00:00Z`) - Date.parse(`${checkedAt}T00:00:00Z`)) / DAY_MS > windowDays;
}

export function isNationalTeamStep(step, country) {
  const home = normalizeCountry(country);
  const organization = String(step?.organization ?? "")
    .trim()
    .replace(/\s+(?:U-?\d{2}\b.*|national team.*|olympic.*)$/i, "");
  return Boolean(home) && normalizeCountry(organization) === home;
}

const regions = new Map();
for (const [bucket, countries] of Object.entries({
  "europe-other": [
    "Albania", "Andorra", "Armenia", "Austria", "Azerbaijan", "Belarus", "Belgium", "Bosnia and Herzegovina",
    "Bulgaria", "Croatia", "Cyprus", "Czech Republic", "Czechia", "Denmark", "England", "Estonia", "Faroe Islands",
    "Finland", "France", "Georgia", "Germany", "Gibraltar", "Greece", "Hungary", "Iceland", "Ireland", "Israel",
    "Italy", "Kazakhstan", "Kosovo", "Latvia", "Liechtenstein", "Lithuania", "Luxembourg", "Malta", "Moldova",
    "Montenegro", "Netherlands", "North Macedonia", "Northern Ireland", "Norway", "Poland", "Portugal",
    "Republic of Ireland", "Romania", "Russia", "San Marino", "Scotland", "Serbia", "Slovakia", "Slovenia",
    "Spain", "Sweden", "Switzerland", "Turkey", "Türkiye", "Ukraine", "Wales"
  ],
  "asia-other": [
    "Afghanistan", "Bahrain", "Bangladesh", "Bhutan", "Brunei", "Brunei Darussalam", "Cambodia", "China",
    "Chinese Taipei", "DPR Korea", "Guam", "Hong Kong", "India", "Indonesia", "Iran", "Iraq", "Japan", "Jordan",
    "Korea DPR", "Kuwait", "Kyrgyz Republic", "Kyrgyzstan", "Laos", "Lebanon", "Macau", "Malaysia", "Maldives",
    "Mongolia", "Myanmar", "Nepal", "North Korea", "Northern Mariana Islands", "Oman", "Pakistan", "Palestine",
    "Philippines", "Qatar", "Saudi Arabia", "Singapore", "South Korea", "Sri Lanka", "Syria", "Tajikistan",
    "Thailand", "Timor-Leste", "Turkmenistan", "United Arab Emirates", "Uzbekistan", "Vietnam", "Yemen"
  ],
  "americas-other": [
    "Anguilla", "Antigua and Barbuda", "Argentina", "Aruba", "Bahamas", "Barbados", "Belize", "Bermuda",
    "Bolivia", "Bonaire", "Brazil", "British Virgin Islands", "Canada", "Cayman Islands", "Chile", "Colombia",
    "Costa Rica", "Cuba", "Curaçao", "Dominica", "Dominican Republic", "Ecuador", "El Salvador", "French Guiana",
    "Grenada", "Guadeloupe", "Guatemala", "Guyana", "Haiti", "Honduras", "Jamaica", "Martinique", "Mexico",
    "Montserrat", "Nicaragua", "Panama", "Paraguay", "Peru", "Puerto Rico", "Saint Kitts and Nevis", "Saint Lucia",
    "Saint Martin", "Saint Vincent and the Grenadines", "Sint Maarten", "Suriname", "Trinidad and Tobago",
    "Turks and Caicos Islands", "United States", "Uruguay", "US Virgin Islands", "Venezuela"
  ],
  "oceania-other": [
    "American Samoa", "Australia", "Cook Islands", "Fiji", "New Caledonia", "New Zealand", "Papua New Guinea",
    "Samoa", "Solomon Islands", "Tahiti", "Tonga", "Vanuatu"
  ]
})) {
  for (const country of countries) regions.set(normalizeCountry(country), bucket);
}

const bigFiveCountries = new Set(["england", "france", "germany", "italy", "spain"]);

export function getRegionBucket(country) {
  return regions.get(normalizeCountry(country)) ?? "unknown";
}

export function inferOverseasBucket(player, clubTeamLevel) {
  if (!hasForeignRegistration(player)) return "domestic";
  const country = normalizeCountry(player.registration_club.country);
  const override = player.overseas_bucket_override;
  if (override && override !== "big-five") return override;
  if (bigFiveCountries.has(country)) {
    if (
      clubTeamLevel === "u19-youth" || clubTeamLevel === "u21-u23" ||
      player.registration_club.organization_type === "club-academy"
    ) return "big-five-youth";
    if (override === "big-five" && clubTeamLevel === "first-team") return "big-five";
    return "unknown";
  }
  return getRegionBucket(country);
}
