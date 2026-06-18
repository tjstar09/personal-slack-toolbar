/**
 * @file Search Index Module — FTS5-based full-text search across submissions.
 *
 * Uses windhawk.storage (SQLite wrapper) to create and query monthly-sharded
 * FTS5 virtual tables. Falls back to LIKE queries if FTS5 is unavailable.
 */

const SEARCH_TABLE_PREFIX = 'messages_';  // e.g., messages_202606

/**
 * Returns the shard name for a given date.
 * @param {Date} date
 * @returns {string} e.g., "messages_202606"
 */
function shardName(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${SEARCH_TABLE_PREFIX}${y}${m}`;
}

/**
 * Current month shard name.
 * @returns {string}
 */
function currentShard() {
  return shardName(new Date());
}

/**
 * Initializes the search index for the current month.
 * Creates an FTS5 table if it doesn't exist. Falls back to regular table.
 */
function initializeIndex() {
  const shard = currentShard();
  try {
    // Attempt FTS5 creation
    windhawk.storage.exec(
      `CREATE VIRTUAL TABLE IF NOT EXISTS ${shard} USING fts5(
        id, timestamp, content_md, source_doc_id, tags,
        tokenize='porter unicode61'
      )`
    );
    console.log(`[SlackToolbar] Search index initialized: ${shard} (FTS5)`);
    return true;
  } catch (e) {
    console.warn(`[SlackToolbar] FTS5 creation failed, using LIKE fallback: ${e.message}`);
    try {
      windhawk.storage.exec(
        `CREATE TABLE IF NOT EXISTS ${shard} (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          timestamp TEXT,
          content_md TEXT,
          source_doc_id TEXT,
          tags TEXT
        )`
      );
      return true;
    } catch (e2) {
      console.error(`[SlackToolbar] Failed to create search table: ${e2.message}`);
      return false;
    }
  }
}

/**
 * Adds a message to the search index.
 * @param {object} message - { timestamp, content_md, source_doc_id, tags }
 */
function indexMessage(message) {
  const shard = shardName(new Date(message.timestamp || Date.now()));
  try {
    windhawk.storage.exec(
      `INSERT INTO ${shard} (timestamp, content_md, source_doc_id, tags)
       VALUES (?, ?, ?, ?)`,
      [
        message.timestamp || new Date().toISOString(),
        message.content_md || '',
        message.source_doc_id || '',
        Array.isArray(message.tags) ? message.tags.join(',') : (message.tags || '')
      ]
    );
  } catch (e) {
    console.error(`[SlackToolbar] Failed to index message: ${e.message}`);
  }
}

/**
 * Performs a full-text search across all shards within the retention window.
 * @param {string} query - Search term
 * @param {object} options - { maxResults, shardMonths }
 * @returns {Array<{ id, timestamp, content_md, source_doc_id, tags, shard }>}
 */
function searchMessages(query, options = {}) {
  const maxResults = options.maxResults || 50;
  const shardMonths = options.shardMonths || 3;
  const results = [];

  // Search across recent shards
  for (let i = 0; i < shardMonths; i++) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const shard = shardName(d);

    try {
      let rows;
      try {
        rows = windhawk.storage.exec(
          `SELECT id, timestamp, content_md, source_doc_id, tags
           FROM ${shard}
           WHERE content_md MATCH ?`,
          [query]
        );
      } catch {
        // FTS5 MATCH failed, fall back to LIKE
        rows = windhawk.storage.exec(
          `SELECT id, timestamp, content_md, source_doc_id, tags
           FROM ${shard}
           WHERE content_md LIKE ?`,
          [`%${query}%`]
        );
      }

      for (const row of rows) {
        results.push({
          id: row[0],
          timestamp: row[1],
          content_md: row[2],
          source_doc_id: row[3],
          tags: row[4],
          shard
        });
        if (results.length >= maxResults) break;
      }
    } catch (e) {
      // Shard may not exist yet — skip
      console.warn(`[SlackToolbar] Shard ${shard} not found, skipping.`);
    }

    if (results.length >= maxResults) break;
  }

  // Sort by timestamp descending (most recent first)
  results.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));

  return results.slice(0, maxResults);
}

/**
 * Deletes old shards beyond the retention period.
 * @param {number} keepMonths - Number of monthly shards to retain
 */
function pruneOldShards(keepMonths = 3) {
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - keepMonths);

  for (let i = keepMonths; i < 24; i++) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const shard = shardName(d);

    try {
      // Drop the entire table for old shards
      windhawk.storage.exec(`DROP TABLE IF EXISTS ${shard}`);
    } catch {
      // Table may not exist
    }
  }
}

module.exports = {
  shardName,
  currentShard,
  initializeIndex,
  indexMessage,
  searchMessages,
  pruneOldShards,
  SEARCH_TABLE_PREFIX
};