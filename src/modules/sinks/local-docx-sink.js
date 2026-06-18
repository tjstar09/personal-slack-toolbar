/**
 * @file Local Docx Sink — STUB for Phase 2.
 *
 * Future implementation will use a companion C# script with the
 * OpenXML SDK (DocumentFormat.OpenXml) to generate .docx files.
 *
 * Blocked by:
 * - OpenXML NuGet package dependency in companion C# script
 * - .docx formatting matching the markdown output style
 */

/** @type {ISink} */
const LocalDocxSink = {
  name: 'local-docx',

  /**
   * STUB — not yet implemented.
   * Will append a section to a local .docx file.
   */
  async submit(_content, _metadata) {
    return {
      success: false,
      message: 'Local DOCX sink is not yet implemented (Phase 2). Use "local-md" sink instead.'
    };
  }
};

module.exports = LocalDocxSink;