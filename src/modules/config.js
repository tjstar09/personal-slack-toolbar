/**
 * @file Configuration module for Personal Slack Toolbar.
 * Reads/writes config to windhawk.storage as a JSON blob.
 *
 * Config schema (stored under key `slack-toolbar-config`):
 * {
 *   version: 1,
 *   activeProfile: "default",
 *   profiles: {
 *     "<profileName>": {
 *       hotkey: { modifiers: ["Win", "Shift"], key: "S" },
 *       sink: { type: "local-md", config: { filePath: "..." } },
 *       composer: { defaultChannel: "general", autoPreview: true, theme: "auto" },
 *       search: { maxResults: 50, shardMonths: 3 }
 *     }
 *   }
 * }
 */

const CONFIG_KEY = 'slack-toolbar-config';

/** Default config that ships with the script. */
const DEFAULT_CONFIG = {
  version: 1,
  activeProfile: 'default',
  profiles: {
    default: {
      hotkey: { modifiers: ['Win', 'Shift'], key: 'S' },
      sink: { type: 'local-md', config: { filePath: '%USERPROFILE%\\Documents\\SlackToolbar\\notes.md' } },
      composer: { defaultChannel: 'general', autoPreview: true, theme: 'auto' },
      search: { maxResults: 50, shardMonths: 3 }
    }
  }
};

/** Validates a config object against the expected schema. Returns { valid, errors }. */
function validateConfig(config) {
  const errors = [];

  if (!config || typeof config !== 'object') {
    return { valid: false, errors: ['Config must be an object'] };
  }
  if (typeof config.version !== 'number') errors.push('version must be a number');
  if (typeof config.activeProfile !== 'string') errors.push('activeProfile must be a string');
  if (!config.profiles || typeof config.profiles !== 'object') {
    errors.push('profiles must be an object');
    return { valid: errors.length === 0, errors };
  }

  for (const [name, profile] of Object.entries(config.profiles)) {
    if (!profile.hotkey) errors.push(`profile "${name}": missing hotkey`);
    if (!profile.sink) errors.push(`profile "${name}": missing sink`);
    if (!profile.sink || !profile.sink.type) errors.push(`profile "${name}": sink.type required`);
    if (!profile.composer) errors.push(`profile "${name}": missing composer`);
    if (!profile.search) errors.push(`profile "${name}": missing search`);
  }

  return { valid: errors.length === 0, errors };
}

/** Loads config from windhawk.storage, falling back to DEFAULT_CONFIG. */
function loadConfig() {
  try {
    const raw = windhawk.storage.getItem(CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const { valid, errors } = validateConfig(parsed);
      if (valid) return parsed;
      console.warn('[SlackToolbar] Config validation failed:', errors, '- using defaults');
    }
  } catch (e) {
    console.warn('[SlackToolbar] Failed to load config:', e.message);
  }
  return JSON.parse(JSON.stringify(DEFAULT_CONFIG));
}

/** Saves config to windhawk.storage. */
function saveConfig(config) {
  const { valid, errors } = validateConfig(config);
  if (!valid) {
    throw new Error('Invalid config: ' + errors.join('; '));
  }
  try {
    windhawk.storage.setItem(CONFIG_KEY, JSON.stringify(config));
  } catch (e) {
    console.error('[SlackToolbar] Failed to save config:', e.message);
    throw e;
  }
}

/** Returns the active profile object. */
function getActiveProfile(config) {
  const profile = config.profiles[config.activeProfile];
  if (!profile) {
    console.warn(`[SlackToolbar] Profile "${config.activeProfile}" not found, using "default"`);
    return config.profiles['default'] || DEFAULT_CONFIG.profiles.default;
  }
  return profile;
}

/** Resolves environment variables in a path string (e.g., %USERPROFILE%). */
function resolvePath(path) {
  return path.replace(/%([^%]+)%/g, (_, key) => {
    try {
      // Attempt to read from environment (only available in some Windhawk contexts)
      return windhawk.environment?.[key] || process?.env?.[key] || `%${key}%`;
    } catch {
      return `%${key}%`;
    }
  });
}

module.exports = {
  CONFIG_KEY,
  DEFAULT_CONFIG,
  validateConfig,
  loadConfig,
  saveConfig,
  getActiveProfile,
  resolvePath
};