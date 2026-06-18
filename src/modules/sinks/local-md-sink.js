/**
 * @file Local Md Sink — appends markdown content to a local .md file
 * via the companion C# script's AppendToFile bridge.
 */

const { resolvePath } = require('../config');

/** @type {ISink} */
const LocalMdSink = {
  name: 'local-md',

  /**
   * Submits content by appending to a local .md file.
   * Uses windhawk.callScriptFunction to invoke C# companion.
   *
   * @param {string} content - Formatted markdown content to append
   * @param {object} metadata - { timestamp, channel, tags, attachments, filePath }
   * @returns {Promise<{ success: boolean, message: string }>}
   */
  async submit(content, metadata) {
    const filePath = metadata.filePath || '%USERPROFILE%\\Documents\\SlackToolbar\\notes.md';
    const resolvedPath = resolvePath(filePath);

    // Format the entry with metadata header
    const timestamp = metadata.timestamp || new Date().toISOString().replace('T', ' ').slice(0, 19);
    const channel = metadata.channel || 'general';
    const tags = metadata.tags && metadata.tags.length ? metadata.tags.join(', ') : '';
    const attachments = metadata.attachments && metadata.attachments.length
      ? metadata.attachments.map(a => `  - Attachment: ${a.name || a.path || a}`).join('\n')
      : '';

    const entry = [
      `## ${timestamp}`,
      `**Channel:** #${channel}`,
      tags ? `**Tags:** ${tags}` : '',
      '',
      content,
      attachments ? `\n**Attachments:**\n${attachments}` : ''
    ].filter(Boolean).join('\n');

    // Call the companion C# script via Windhawk IPC
    try {
      if (typeof windhawk !== 'undefined' && windhawk.callScriptFunction) {
        const resultJson = windhawk.callScriptFunction('slack-toolbar-companion', 'AppendToFile', [resolvedPath, entry]);
        const result = JSON.parse(resultJson);
        return result;
      }

      // Fallback: if no C# companion, try direct file write via ActiveX (if allowed)
      const result = await fallbackFileWrite(resolvedPath, entry);
      return result;
    } catch (e) {
      return { success: false, message: `Local Md Sink error: ${e.message}` };
    }
  }
};

/**
 * Fallback file write using Windows Script Host (ActiveXObject).
 * Only works in environments where ActiveX is enabled (typically not in Slack's Chromium).
 */
async function fallbackFileWrite(filePath, content) {
  try {
    const fso = new ActiveXObject('Scripting.FileSystemObject');
    const file = fso.OpenTextFile(filePath, 8, true); // 8 = ForAppending, true = create if not exists
    file.Write(content);
    file.Write('\n\n---\n\n');
    file.Close();
    return { success: true, message: `Appended to ${filePath}` };
  } catch (e) {
    return { success: false, message: `Fallback write failed: ${e.message}` };
  }
}

module.exports = LocalMdSink;