import { describe, it, expect } from 'vitest';

const { registerSink, getSink, listSinks, submitToSink } = require('../../src/modules/sinks/sink-registry');

function createMockSink(name) {
  return {
    name,
    async submit(content, metadata) {
      return { success: true, message: `${name} received: ${content.substring(0, 20)}...` };
    }
  };
}

describe('sink-registry', () => {
  it('should register and retrieve a sink', () => {
    const sink = createMockSink('test-sink');
    registerSink(sink);
    expect(getSink('test-sink')).toBe(sink);
  });

  it('should list registered sinks', () => {
    const sinkA = createMockSink('sink-a');
    const sinkB = createMockSink('sink-b');
    registerSink(sinkA);
    registerSink(sinkB);
    const names = listSinks();
    expect(names).toContain('sink-a');
    expect(names).toContain('sink-b');
  });

  it('should reject registration of invalid sinks', () => {
    expect(() => registerSink({})).toThrow();
    expect(() => registerSink({ name: 'no-submit' })).toThrow();
    expect(() => registerSink(null)).toThrow();
  });

  it('should return null for unknown sink', () => {
    expect(getSink('nonexistent')).toBeNull();
  });

  it('should submit to a sink and get result', async () => {
    const sink = createMockSink('test-sink-2');
    registerSink(sink);
    const result = await submitToSink('test-sink-2', 'Hello world', { channel: 'general' });
    expect(result.success).toBe(true);
    expect(result.message).toContain('test-sink-2 received');
  });

  it('should return error for unknown sink on submit', async () => {
    const result = await submitToSink('unknown', 'content', {});
    expect(result.success).toBe(false);
    expect(result.message).toContain('not found');
  });
});