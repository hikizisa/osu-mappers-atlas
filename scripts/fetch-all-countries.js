const { spawnSync } = require('child_process');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

require('dotenv').config();

const {
  loadUserCountries,
  saveUserCountries,
  loadDiscoveryState,
  saveDiscoveryState
} = require('./lib/discovery-cache');

const OSU_API_KEY = process.env.OSU_API_KEY;
const BASE_URL = 'https://osu.ppy.sh/api';
const DATA_DIR = path.join(__dirname, '..', 'data');
const PUBLIC_DATA_DIR = path.join(__dirname, '..', 'public', 'data');
const COUNTRY_CONFIG_FILE = path.join(DATA_DIR, 'countries.json');
const PUBLIC_COUNTRY_FILE = path.join(PUBLIC_DATA_DIR, 'countries.json');
const FETCH_SCRIPT = path.join(__dirname, 'fetch-mappers.js');
const MAX_BEATMAPS_PER_REQUEST = 500;
const RATE_LIMIT_DELAY = 100;
const MAX_RETRIES = 3;
const DEFAULT_FETCH_START_DATE = '2007-01-01';

function getArg(name, fallback = null) {
  const inline = process.argv.find(arg => arg.startsWith(`--${name}=`));
  if (inline) return inline.split('=').slice(1).join('=');

  const index = process.argv.findIndex(arg => arg === `--${name}`);
  if (index !== -1) return process.argv[index + 1] || fallback;

  return fallback;
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`) || getArg(name) === 'true';
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function readJsonIfExists(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (e) {
    return fallback;
  }
}

function normalizeCountryCode(code) {
  return String(code || '').trim().toUpperCase();
}

function normalizeIdList(ids) {
  if (!Array.isArray(ids)) return [];
  return Array.from(new Set(
    ids
      .map(id => parseInt(id, 10))
      .filter(Number.isFinite)
  ));
}

function loadCountryConfig() {
  const config = readJsonIfExists(COUNTRY_CONFIG_FILE, null);
  if (config?.countries) {
    return config;
  }

  const publicData = readJsonIfExists(PUBLIC_COUNTRY_FILE, null);
  if (publicData?.countries) {
    return {
      defaultFetchStartDate: DEFAULT_FETCH_START_DATE,
      countries: Object.fromEntries(publicData.countries.map(country => [country.code, country]))
    };
  }

  throw new Error('No country list found. Run npm run init-countries first.');
}

function loadExistingMappers() {
  const mappersByCountry = {};
  const checkedUsers = new Set();

  if (!fs.existsSync(PUBLIC_DATA_DIR)) return { mappersByCountry, checkedUsers };

  const files = fs.readdirSync(PUBLIC_DATA_DIR);
  for (const file of files) {
    const match = file.match(/^mappers-([a-z]{2})\.json$/);
    if (!match) continue;

    const countryCode = match[1].toUpperCase();
    try {
      const data = JSON.parse(fs.readFileSync(path.join(PUBLIC_DATA_DIR, file), 'utf8'));
      if (Array.isArray(data.mappers)) {
        const ids = data.mappers.map(m => parseInt(m.user_id, 10)).filter(Number.isFinite);
        mappersByCountry[countryCode] = ids;
        for (const id of ids) {
          checkedUsers.add(id);
        }
      }
    } catch (e) {
      // Ignore invalid or empty files
    }
  }
  return { mappersByCountry, checkedUsers };
}

function hasMapperData(countryCode) {
  const filePath = path.join(PUBLIC_DATA_DIR, `mappers-${countryCode.toLowerCase()}.json`);
  if (!fs.existsSync(filePath)) return false;
  try {
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return data && typeof data.totalMappers === 'number' && data.totalMappers > 0;
  } catch (error) {
    return false;
  }
}

function getExistingMapperIds(countryCode) {
  const file = path.join(PUBLIC_DATA_DIR, `mappers-${countryCode.toLowerCase()}.json`);
  if (!fs.existsSync(file)) return [];
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Array.isArray(data.mappers)) {
      return data.mappers.map(m => parseInt(m.user_id, 10)).filter(Number.isFinite);
    }
  } catch (e) {}
  return [];
}

function selectCountries(allCountries) {
  const explicitCountries = getArg('countries');
  let selected = explicitCountries
    ? explicitCountries.split(',').map(normalizeCountryCode).filter(Boolean)
    : allCountries;

  const onlyMissing = hasFlag('only-missing') || getArg('mode') === 'missing';
  const onlyExisting = hasFlag('only-existing') || getArg('mode') === 'existing';
  if (onlyMissing && onlyExisting) {
    throw new Error('--only-missing and --only-existing cannot be used together.');
  }

  if (onlyMissing) {
    selected = selected.filter(countryCode => !hasMapperData(countryCode));
  }
  if (onlyExisting) {
    selected = selected.filter(countryCode => hasMapperData(countryCode));
  }

  const shardCount = parseInt(getArg('shard-count', '1'), 10);
  const shardIndex = parseInt(getArg('shard-index', '0'), 10);
  if (!Number.isInteger(shardCount) || shardCount < 1) {
    throw new Error('--shard-count must be a positive integer.');
  }
  if (!Number.isInteger(shardIndex) || shardIndex < 0 || shardIndex >= shardCount) {
    throw new Error('--shard-index must be between 0 and shard-count - 1.');
  }

  selected = selected.filter((_, index) => index % shardCount === shardIndex);

  const limit = parseInt(getArg('limit', `${selected.length}`), 10);
  if (Number.isInteger(limit) && limit >= 0) {
    selected = selected.slice(0, limit);
  }

  return selected;
}

async function makeApiRequest(url, params = {}, retries = MAX_RETRIES) {
  try {
    const response = await axios.get(url, { params, timeout: 30000 });
    return response.data;
  } catch (error) {
    if (retries > 0 && (error.response?.status === 429 || error.response?.status >= 500)) {
      await delay(RATE_LIMIT_DELAY * 5);
      return makeApiRequest(url, params, retries - 1);
    }
    throw error;
  }
}

async function discoverMappersByCountry(countryCodes, options = {}) {
  if (!OSU_API_KEY) {
    throw new Error('OSU_API_KEY environment variable is required.');
  }

  const {
    discoveryMode = 'recent',
    sinceDate = null,
    maxRequests = 100,
    recentDays = 30
  } = options;

  const countrySet = new Set(countryCodes);
  const { mappersByCountry, checkedUsers } = loadExistingMappers();
  const discovered = Object.fromEntries(
    countryCodes.map(countryCode => [countryCode, mappersByCountry[countryCode] || []])
  );
  const userCountries = loadUserCountries();
  const discoveryState = loadDiscoveryState();
  let since = sinceDate;
  if (!since) {
    if (discoveryMode === 'recent') {
      const d = new Date();
      d.setDate(d.getDate() - recentDays);
      since = d.toISOString().replace('T', ' ').substring(0, 19);
    } else if (discoveryMode === 'historical' || discoveryMode === 'backfill') {
      since = discoveryState.historicalCursor || DEFAULT_FETCH_START_DATE;
    } else {
      since = DEFAULT_FETCH_START_DATE;
    }
  }

  console.log(`Starting discovery in [${discoveryMode.toUpperCase()}] mode from ${since} (max ${maxRequests} requests)...`);
  console.log(`Pre-cached user countries available: ${Object.keys(userCountries).length}`);

  let requestCount = 0;
  let totalBeatmapsChecked = 0;
  let newUsersDiscovered = 0;
  let cachedHits = 0;
  let discoveryFailed = false;
  const pendingUserIds = new Set();

  async function resolveUserCountry(creatorId) {
    const strId = String(creatorId);
    const cachedCountryCode = normalizeCountryCode(userCountries[strId]);
    if (cachedCountryCode) {
      cachedHits++;
      return { countryCode: cachedCountryCode, failed: false };
    }

    try {
      const userData = await makeApiRequest(`${BASE_URL}/get_user`, {
        k: OSU_API_KEY,
        u: creatorId,
        type: 'id'
      });

      const user = Array.isArray(userData) ? userData[0] : null;
      const countryCode = normalizeCountryCode(user?.country);
      if (countryCode) {
        userCountries[strId] = countryCode;
        newUsersDiscovered++;
      }
      return { countryCode, failed: false };
    } catch (error) {
      console.error(`Failed to check user ${creatorId}: ${error.message}`);
      return { countryCode: null, failed: true };
    } finally {
      await delay(RATE_LIMIT_DELAY);
    }
  }

  const previouslyPendingUserIds = normalizeIdList(discoveryState.pendingUserIds || []);
  if (previouslyPendingUserIds.length > 0) {
    console.log(`Retrying ${previouslyPendingUserIds.length} unresolved user lookups...`);
  }
  for (const creatorId of previouslyPendingUserIds) {
    checkedUsers.add(creatorId);
    const { countryCode, failed } = await resolveUserCountry(creatorId);
    if (failed) {
      pendingUserIds.add(creatorId);
    } else if (countryCode && countrySet.has(countryCode)) {
      discovered[countryCode].push(creatorId);
    }
  }

  while (requestCount < maxRequests) {
    console.log(`Discovery request ${requestCount + 1}/${maxRequests}: beatmaps since ${since}`);
    let beatmaps;
    try {
      beatmaps = await makeApiRequest(`${BASE_URL}/get_beatmaps`, {
        k: OSU_API_KEY,
        since,
        limit: MAX_BEATMAPS_PER_REQUEST
      });
    } catch (err) {
      console.error(`Failed discovery request at ${since}:`, err.message);
      discoveryFailed = true;
      break;
    }

    if (!Array.isArray(beatmaps) || beatmaps.length === 0) {
      if (discoveryMode === 'historical' || discoveryMode === 'backfill') {
        discoveryState.historicalComplete = true;
      }
      break;
    }

    totalBeatmapsChecked += beatmaps.length;

    for (const beatmap of beatmaps) {
      const creatorId = parseInt(beatmap.creator_id, 10);
      if (!Number.isFinite(creatorId) || checkedUsers.has(creatorId)) {
        continue;
      }

      checkedUsers.add(creatorId);
      const { countryCode, failed } = await resolveUserCountry(creatorId);
      if (failed) {
        pendingUserIds.add(creatorId);
      } else if (countryCode && countrySet.has(countryCode)) {
        discovered[countryCode].push(creatorId);
      }
    }

    const lastBeatmap = beatmaps[beatmaps.length - 1];
    const nextSince = lastBeatmap.approved_date || lastBeatmap.last_update || since;
    if (nextSince === since) {
      requestCount += 1;
    } else {
      since = nextSince;
      requestCount += 1;
      if (discoveryMode === 'historical' || discoveryMode === 'backfill') {
        discoveryState.historicalCursor = since;
      }
    }

    await delay(RATE_LIMIT_DELAY);
  }

  for (const countryCode of countryCodes) {
    discovered[countryCode] = normalizeIdList(discovered[countryCode]);
  }

  // Update & persist caches
  saveUserCountries(userCountries);

  discoveryState.lastUpdated = new Date().toISOString();
  discoveryState.totalBeatmapsScanned = (discoveryState.totalBeatmapsScanned || 0) + totalBeatmapsChecked;
  discoveryState.totalUsersCached = Object.keys(userCountries).length;
  discoveryState.pendingUserIds = normalizeIdList([...pendingUserIds]);
  if (discoveryMode === 'recent') {
    discoveryState.lastRecentDiscovery = new Date().toISOString();
  } else if (discoveryMode === 'historical' || discoveryMode === 'backfill') {
    discoveryState.historicalCursor = since;
  }
  saveDiscoveryState(discoveryState);

  console.log(`Checked ${checkedUsers.size} unique users across ${totalBeatmapsChecked} beatmaps.`);
  console.log(`Cache stats: ${cachedHits} hits, ${newUsersDiscovered} new users cached (total cached: ${Object.keys(userCountries).length}).`);
  console.log(`Unresolved user lookups queued for retry: ${discoveryState.pendingUserIds.length}.`);
  if (discoveryMode === 'historical' || discoveryMode === 'backfill') {
    console.log(`Historical cursor advanced to: ${discoveryState.historicalCursor}`);
  }

  return {
    generatedAt: new Date().toISOString(),
    source: `${BASE_URL}/get_beatmaps`,
    since,
    discoveryMode,
    maxRequests,
    discoveryFailed,
    checkedUserCount: checkedUsers.size,
    totalBeatmapsChecked,
    countries: discovered
  };
}

function writeDiscoveryFile(filePath, discovery) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(discovery, null, 2) + '\n');
}

function loadOrCreateDiscovery(countryCodes, options) {
  const discoveryFile = getArg('discovery-file');
  const refreshDiscovery = hasFlag('refresh-discovery');

  if (discoveryFile && fs.existsSync(discoveryFile) && !refreshDiscovery) {
    console.log(`Loading discovery from ${discoveryFile}`);
    return Promise.resolve(readJsonIfExists(discoveryFile, { countries: {} }));
  }

  return discoverMappersByCountry(countryCodes, options).then(discovery => {
    if (discoveryFile) {
      writeDiscoveryFile(discoveryFile, discovery);
      console.log(`Discovery saved to ${discoveryFile}`);
    }
    return discovery;
  });
}

function writeEmptyCountryData(countryCode, country) {
  const currentTime = new Date().toISOString();
  const outputFile = path.join(PUBLIC_DATA_DIR, `mappers-${countryCode.toLowerCase()}.json`);
  const outputData = {
    country: {
      code: countryCode,
      name: country?.name || countryCode,
      demonym: country?.demonym || country?.name || countryCode,
      nativeName: country?.nativeName || country?.name || countryCode
    },
    lastUpdated: currentTime,
    totalMappers: 0,
    totalBeatmaps: 0,
    totalBeatmapsets: 0,
    totalOwnBeatmapsets: 0,
    totalGuestBeatmapsets: 0,
    totalGuestDiffs: 0,
    totalOwnDifficulties: 0,
    scanType: 'shared-discovery-empty',
    mappers: []
  };

  fs.mkdirSync(PUBLIC_DATA_DIR, { recursive: true });
  fs.writeFileSync(outputFile, JSON.stringify(outputData, null, 2) + '\n');
  console.log(`Wrote empty mapper data for ${countryCode}`);
}

function runCountryFetch(countryCode, mapperIds) {
  console.log(`\n=== Fetching ${countryCode} for ${mapperIds.length} mapper IDs ===`);

  const result = spawnSync(process.execPath, [FETCH_SCRIPT, '--country', countryCode, '--skip-discovery'], {
    cwd: path.join(__dirname, '..'),
    stdio: 'inherit',
    env: {
      ...process.env,
      MAPPER_COUNTRY: countryCode,
      EXTRA_MAPPER_IDS: mapperIds.join(','),
      SKIP_COUNTRY_DISCOVERY: 'true'
    }
  });

  if (result.error) {
    console.error(`Failed to launch fetch for ${countryCode}: ${result.error.message}`);
    return 1;
  }
  return Number.isInteger(result.status) ? result.status : 1;
}

async function main() {
  const config = loadCountryConfig();
  const allCountries = Object.values(config.countries)
    .map(country => normalizeCountryCode(country.code))
    .filter(Boolean)
    .sort();
  const selectedCountries = selectCountries(allCountries);

  const discoveryMode = getArg('discovery-mode') || getArg('mode-discovery') || (hasFlag('historical') ? 'historical' : 'recent');
  const explicitSince = getArg('since', null);
  const recentDays = parseInt(getArg('recent-days', '30'), 10);
  const maxRequests = parseInt(getArg('max-discovery-requests', discoveryMode === 'historical' ? '150' : '30'), 10);
  const dryRun = hasFlag('dry-run');
  const discoverOnly = hasFlag('discover-only');
  const writeEmpty = hasFlag('write-empty');
  const continueOnError = hasFlag('continue-on-error') || getArg('continue-on-error') === 'true';

  if (!Number.isInteger(maxRequests) || maxRequests < 1) {
    throw new Error('--max-discovery-requests must be a positive integer.');
  }

  console.log(`Loaded ${allCountries.length} countries.`);
  console.log(`Selected ${selectedCountries.length} countries: ${selectedCountries.join(', ') || '(none)'}`);

  if (selectedCountries.length === 0 && !discoverOnly) {
    console.log('No selected countries require fetching; skipping discovery.');
    return;
  }

  const discovery = await loadOrCreateDiscovery(allCountries, {
    discoveryMode,
    sinceDate: explicitSince,
    maxRequests,
    recentDays
  });
  const cachedIdsByCountry = {};
  for (const [userId, countryCode] of Object.entries(loadUserCountries())) {
    const normalizedCountryCode = normalizeCountryCode(countryCode);
    if (!cachedIdsByCountry[normalizedCountryCode]) {
      cachedIdsByCountry[normalizedCountryCode] = [];
    }
    cachedIdsByCountry[normalizedCountryCode].push(userId);
  }

  const discoveredCounts = Object.fromEntries(
    selectedCountries.map(countryCode => [
      countryCode,
      normalizeIdList(discovery.countries?.[countryCode] || []).length
    ])
  );

  console.log(`Selected-country newly discovered mapper counts: ${JSON.stringify(discoveredCounts)}`);

  if (dryRun || discoverOnly || selectedCountries.length === 0) {
    if (discovery.discoveryFailed) process.exitCode = 1;
    return;
  }

  const failures = [];
  for (const countryCode of selectedCountries) {
    const discoveredIds = normalizeIdList(discovery.countries?.[countryCode] || []);
    const cachedIds = normalizeIdList(cachedIdsByCountry[countryCode] || []);
    const existingIds = getExistingMapperIds(countryCode);
    const manualIds = normalizeIdList(config.countries?.[countryCode]?.manualMapperIds || []);
    const allMapperIds = normalizeIdList([...manualIds, ...existingIds, ...cachedIds, ...discoveredIds]);

    if (allMapperIds.length === 0) {
      if (writeEmpty) {
        writeEmptyCountryData(countryCode, config.countries[countryCode]);
      } else {
        console.log(`Skipping ${countryCode}; no discovered or existing mapper IDs.`);
      }
      continue;
    }

    const status = runCountryFetch(countryCode, allMapperIds);
    if (status !== 0) {
      failures.push({ countryCode, status });
      if (!continueOnError) break;
    }
  }

  if (failures.length > 0) {
    console.error(`Failed countries: ${failures.map(failure => `${failure.countryCode}(${failure.status})`).join(', ')}`);
    process.exit(1);
  }
  if (discovery.discoveryFailed) {
    console.error('Mapper discovery was incomplete; see the earlier API error.');
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error(error);
    process.exit(1);
  });
}
