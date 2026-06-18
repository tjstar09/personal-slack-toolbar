import { describe, it, expect } from 'vitest';

// Mock windhawk global
global.windhawk = {
  storage: {
    getItem: () => null,
    setItem: () => {}
  },
  environment: {
    USERPROFILE: 'C:\\Users\\TestUser'
  }
};

// Import after mock
const { validateConfig, loadConfig, getActiveProfile, resolvePath, DEFAULT_CONFIG } = require('../../src/modules/config');

describe('validateConfig', () => {
  it('should return valid for a correct config', () => {
    const config = {
      version: 1,
      activeProfile: 'default',
      profiles: {
        default: {
          hotkey: { modifiers: ['Win'], key: 'S' },
          sink: { type: 'local-md', config: { filePath: 'test.md' } },
          composer: { defaultChannel: 'general', autoPreview: true, theme: 'auto' },
          search: { maxResults: 50, shardMonths: 3 }
        }
      }
    };
    const result = validateConfig(config);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('should reject null config', () => {
    const result = validateConfig(null);
    expect(result.valid).toBe(false);
  });

  it('should reject config without version', () => {
    const result = validateConfig({ activeProfile: 'test', profiles: {} });
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('version must be a number');
  });

  it('should reject config without activeProfile', () => {
    const result = validateConfig({ version: 1, profiles: {} });
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('activeProfile must be a string');
  });

  it('should reject config without profiles', () => {
    const result = validateConfig({ version: 1, activeProfile: 'default' });
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('profiles must be an object');
  });

  it('should detect missing hotkey in a profile', () => {
    const config = {
      version: 1,
      activeProfile: 'test',
      profiles: {
        test: {
          sink: { type: 'local-md', config: {} },
          composer: { defaultChannel: 'general', autoPreview: true, theme: 'auto' },
          search: { maxResults: 50, shardMonths: 3 }
        }
      }
    };
    const result = validateConfig(config);
    expect(result.valid).toBe(false);
    expect(result.errors.some(e => e.includes('missing hotkey'))).toBe(true);
  });
});

describe('getActiveProfile', () => {
  it('should return the active profile by name', () => {
    const config = {
      version: 1,
      activeProfile: 'work',
      profiles: {
        default: { hotkey: {}, sink: { type: 'local-md', config: {} }, composer: {}, search: {} },
        work: { hotkey: {}, sink: { type: 'google-drive', config: {} }, composer: {}, search: {} }
      }
    };
    const profile = getActiveProfile(config);
    expect(profile.sink.type).toBe('google-drive');
  });

  it('should fall back to default if active profile is missing', () => {
    const config = {
      version: 1,
      activeProfile: 'nonexistent',
      profiles: {
        default: { hotkey: {}, sink: { type: 'local-md', config: {} }, composer: {}, search: {} }
      }
    };
    const profile = getActiveProfile(config);
    expect(profile.sink.type).toBe('local-md');
  });
});

describe('resolvePath', () => {
  it('should resolve %USERPROFILE%', () => {
    const result = resolvePath('%USERPROFILE%\\Documents\\test.md');
    expect(result).toBe('C:\\Users\\TestUser\\Documents\\test.md');
  });

  it('should leave path unchanged if no env vars', () => {
    const result = resolvePath('C:\\direct\\path.md');
    expect(result).toBe('C:\\direct\\path.md');
  });
});

describe('loadConfig', () => {
  it('should return DEFAULT_CONFIG when storage is empty', () => {
    const config = loadConfig();
    expect(config.version).toBe(DEFAULT_CONFIG.version);
    expect(config.activeProfile).toBe('default');
  });
});