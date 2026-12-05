const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.join(__dirname, '..', '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const PUBLIC_DATA_DIR = path.join(ROOT_DIR, 'public', 'data');
const USER_COUNTRIES_FILE = path.join(DATA_DIR, 'user-countries.json');
const DISCOVERY_STATE_FILE = path.join(DATA_DIR, 'discovery-state.json');
const COUNTRY_CONFIG_FILE = path.join(DATA_DIR, 'countries.json');

function readJsonIfExists(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    console.error(`Warning: Failed to parse ${filePath}:`, error.message);
    return fallback;
  }
}

function writeJsonAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.tmp.${Date.now()}`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tempPath, filePath);
}

function loadUserCountries() {
  const cache = readJsonIfExists(USER_COUNTRIES_FILE, {});

  // Prepopulate from existing public/data/mappers-*.json if cache is missing entries
  if (fs.existsSync(PUBLIC_DATA_DIR)) {
    const files = fs.readdirSync(PUBLIC_DATA_DIR).filter(f => f.startsWith('mappers-') && f.endsWith('.json'));
    for (const file of files) {
      const countryCode = file.replace(/^mappers-/, '').replace(/\.json$/, '').toUpperCase();
      try {
        const data = JSON.parse(fs.readFileSync(path.join(PUBLIC_DATA_DIR, file), 'utf8'));
        if (Array.isArray(data.mappers)) {
          for (const mapper of data.mappers) {
            const uid = String(mapper.user_id || '').trim();
            if (uid && !cache[uid]) {
              cache[uid] = countryCode;
            }
          }
        }
      } catch (e) {}
    }
  }

  // Also include manualMapperIds from countries.json
  const countryConfig = readJsonIfExists(COUNTRY_CONFIG_FILE, null);
  if (countryConfig?.countries) {
    for (const [code, country] of Object.entries(countryConfig.countries)) {
      if (Array.isArray(country.manualMapperIds)) {
        for (const id of country.manualMapperIds) {
          const uid = String(id).trim();
          if (uid && !cache[uid]) {
            cache[uid] = code.toUpperCase();
          }
        }
      }
    }
  }

  return cache;
}

function saveUserCountries(cache) {
  const sortedCache = Object.keys(cache)
    .sort((a, b) => parseInt(a, 10) - parseInt(b, 10))
    .reduce((acc, key) => {
      acc[key] = cache[key];
      return acc;
    }, {});

  writeJsonAtomic(USER_COUNTRIES_FILE, sortedCache);
}

function loadDiscoveryState() {
  return readJsonIfExists(DISCOVERY_STATE_FILE, {
    historicalCursor: '2007-01-01',
    historicalComplete: false,
    pendingUserIds: [],
    lastRecentDiscovery: null,
    lastUpdated: null,
    totalBeatmapsScanned: 0,
    totalUsersCached: 0
  });
}

function saveDiscoveryState(state) {
  writeJsonAtomic(DISCOVERY_STATE_FILE, state);
}

module.exports = {
  USER_COUNTRIES_FILE,
  DISCOVERY_STATE_FILE,
  loadUserCountries,
  saveUserCountries,
  loadDiscoveryState,
  saveDiscoveryState,
  readJsonIfExists,
  writeJsonAtomic
};
