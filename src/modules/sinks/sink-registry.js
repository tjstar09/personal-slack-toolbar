/**
 * @file Sink Registry — abstract interface for document sinks.
 *
 * A sink is a destination for submitted markdown content.
 * Each sink implements the ISink interface:
 *
 * interface ISink {
 *   name: string;                          // Unique identifier, e.g. "local-md"
 *   submit(content, metadata): Promise<{ success: boolean, message: string }>;
 * }
 */

/** Registry of all available sinks, keyed by name. */
const _registry = new Map();

/**
 * Registers a sink implementation.
 * @param {ISink} sink - Must have { name, submit() }
 */
function registerSink(sink) {
  if (!sink || typeof sink.name !== 'string' || typeof sink.submit !== 'function') {
    throw new Error('Sink must have a string "name" and a function "submit"');
  }
  if (_registry.has(sink.name)) {
    console.warn(`[SlackToolbar] Overwriting existing sink: ${sink.name}`);
  }
  _registry.set(sink.name, sink);
}

/**
 * Returns a sink by name, or null if not found.
 * @param {string} name
 * @returns {ISink|null}
 */
function getSink(name) {
  return _registry.get(name) || null;
}

/**
 * Returns all registered sink names.
 * @returns {string[]}
 */
function listSinks() {
  return Array.from(_registry.keys());
}

/**
 * Submits content to the named sink.
 * @param {string} sinkName
 * @param {string} content - Markdown content
 * @param {object} metadata - { timestamp, channel, tags, attachments? }
 * @returns {Promise<{ success: boolean, message: string }>}
 */
async function submitToSink(sinkName, content, metadata) {
  const sink = _registry.get(sinkName);
  if (!sink) {
    return { success: false, message: `Sink "${sinkName}" not found. Available: ${listSinks().join(', ') || 'none'}` };
  }
  try {
    return await sink.submit(content, metadata);
  } catch (e) {
    return { success: false, message: `Sink "${sinkName}" error: ${e.message}` };
  }
}

module.exports = {
  registerSink,
  getSink,
  listSinks,
  submitToSink
};