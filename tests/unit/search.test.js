import { describe, it, expect } from 'vitest';

const { shardName, currentShard, SEARCH_TABLE_PREFIX } = require('../../src/modules/search');

describe('shardName', () => {
  it('should generate correct shard name for a given date', () => {
    const date = new Date('2026-06-15');
    expect(shardName(date)).toBe('messages_202606');
  });

  it('should zero-pad month', () => {
    const date = new Date('2026-01-01');
    expect(shardName(date)).toBe('messages_202601');
  });

  it('should handle December', () => {
    const date = new Date('2026-12-01');
    expect(shardName(date)).toBe('messages_202612');
  });
});

describe('currentShard', () => {
  it('should return a shard matching the current year and month', () => {
    const now = new Date();
    const expected = `messages_${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    expect(currentShard()).toBe(expected);
  });
});

describe('SEARCH_TABLE_PREFIX', () => {
  it('should be the correct prefix', () => {
    expect(SEARCH_TABLE_PREFIX).toBe('messages_');
  });
});