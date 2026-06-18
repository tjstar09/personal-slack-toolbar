/**
 * @file Google Drive Sink — STUB for Phase 2.
 *
 * Future implementation will use OAuth 2.0 PKCE flow to authenticate
 * with Google Drive API v3 and append content to a Google Doc.
 *
 * Dependencies (to be bundled):
 * - Google Identity Services library (GIS) for OAuth
 * - Google Drive API v3 client
 *
 * Blocked by:
 * - OAuth redirect URI handling in Electron renderer (custom protocol)
 * - Google API consent screen verification
 */

/** @type {ISink} */
const GoogleDriveSink = {
  name: 'google-drive',

  /**
   * STUB — not yet implemented.
   * Will append markdown content to a Google Doc.
   */
  async submit(_content, _metadata) {
    return {
      success: false,
      message: 'Google Drive sink is not yet implemented (Phase 2). Use "local-md" sink instead.'
    };
  }
};

module.exports = GoogleDriveSink;