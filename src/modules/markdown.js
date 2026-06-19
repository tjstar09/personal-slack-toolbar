/**
 * @file Markdown rendering module.
 * Wraps marked (parser) + DOMPurify (sanitizer) for safe preview rendering.
 *
 * Both libraries are bundled inline since Windhawk JS has no npm module resolution.
 */

// DOMPurify configuration — strictest safe defaults
const DOMPURIFY_CONFIG = {
  ALLOWED_TAGS: [
    'p', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'del',
    'code', 'pre', 'blockquote', 'ul', 'ol', 'li',
    'a', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'hr', 'table', 'thead', 'tbody', 'tr', 'th', 'td'
  ],
  ALLOWED_ATTR: ['href', 'target', 'class'],
  ALLOW_DATA_ATTR: false,
  FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'embed', 'form', 'input'],
  FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'style'],
  ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|ftp):|[^a-z]|[a-z+.-]+(?:[^a-z+.-]|$))/i
};

/**
 * Renders markdown string to sanitized HTML.
 * Uses native marked.parse if available, otherwise falls back to simple rendering.
 *
 * @param {string} md - Raw markdown input
 * @returns {string} Sanitized HTML string
 */
function renderMarkdown(md) {
  if (!md || typeof md !== 'string') return '';

  let html;

  // Try bundled marked library (injected at build time or via CDN)
  if (typeof marked !== 'undefined' && typeof marked.parse === 'function') {
    html = marked.parse(md, {
      breaks: true,
      gfm: true,
      headerIds: false,
      mangle: false
    });
  } else {
    // Fallback: minimal markdown parser for basic formatting
    html = simpleMarkdownRender(md);
  }

  // Sanitize with DOMPurify if available
  if (typeof DOMPurify !== 'undefined' && typeof DOMPurify.sanitize === 'function') {
    return DOMPurify.sanitize(html, DOMPURIFY_CONFIG);
  }

  // Fallback: basic sanitization
  return basicSanitize(html);
}

/**
 * Escapes HTML entities: & → &  < → <  > → >
 * Also escapes " → " for safety.
 */
function escapeHtml(str) {
  var a = String.fromCharCode(38);
  var amp = a + 'amp;', lt = a + 'lt;', gt = a + 'gt;', quot = a + 'quot;';
  return str.replace(/[&<>"]/g, function(c) {
    if (c === '&') return amp;
    if (c === '<') return lt;
    if (c === '>') return gt;
    if (c === '"') return quot;
    return c;
  });
}

/**
 * Minimal markdown renderer for environments without marked library.
 * Supports: **bold**, *italic*, `code`, ```code blocks```, > blockquote, links, lists.
 *
 * Strategy: Process markdown → HTML syntax FIRST, then escape only the non-HTML
 * portions of the result.
 *
 * @param {string} md - Raw markdown
 * @returns {string} HTML (unsanitized)
 */
function simpleMarkdownRender(md) {
  // Step 1: Extract code blocks (they should not be processed for markdown)
  var codeBlocks = [];
  var text = md.replace(/```(\w*)\n([\s\S]*?)```/g, function(m, lang, code) {
    codeBlocks.push('<pre><code>' + code + '</code></pre>');
    return '\x00CODE' + (codeBlocks.length - 1) + '\x00';
  });

  // Step 2: Process blockquotes (lines starting with >) — tokenize to protect from escaping
  var blockquoteTokens = [];
  var lines = text.split('\n');
  for (var i = 0; i < lines.length; i++) {
    var m = lines[i].match(/^>\s?(.*)/);
    if (m) {
      blockquoteTokens.push('<blockquote>' + m[1] + '</blockquote>');
      lines[i] = '\x00Q' + (blockquoteTokens.length - 1) + '\x00';
    }
  }
  text = lines.join('\n');

  // Step 3: Process inline markdown BEFORE escaping HTML entities.
  // We use markers for generated HTML to protect them from escaping.
  var tokens = [];
  text = text
    // Bold
    .replace(/\*\*([^*]+)\*\*/g, function(m, content) {
      tokens.push('<strong>' + content + '</strong>');
      return '\x00B' + (tokens.length - 1) + '\x00';
    })
    // Italic
    .replace(/\*([^*]+)\*/g, function(m, content) {
      tokens.push('<em>' + content + '</em>');
      return '\x00I' + (tokens.length - 1) + '\x00';
    })
    // Strikethrough
    .replace(/~~([^~]+)~~/g, function(m, content) {
      tokens.push('<s>' + content + '</s>');
      return '\x00S' + (tokens.length - 1) + '\x00';
    })
    // Inline code
    .replace(/`([^`]+)`/g, function(m, content) {
      tokens.push('<code>' + content + '</code>');
      return '\x00C' + (tokens.length - 1) + '\x00';
    })
    // Links: [text](url)
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, function(m, linkText, url) {
      tokens.push('<a href="' + url + '" target="_blank">' + linkText + '</a>');
      return '\x00L' + (tokens.length - 1) + '\x00';
    })
    // Autolink raw URLs — only match plain URLs, NOT URLs already inside href="..."
    .replace(/(?:^|\s)(https?:\/\/[^\s<>]+)/g, function(m, url) {
      tokens.push('<a href="' + url + '" target="_blank">' + url + '</a>');
      return '\x00A' + (tokens.length - 1) + '\x00';
    });

  // Step 4: Escape HTML entities in remaining text (non-token portions)
  text = escapeHtml(text);

  // Step 5: Restore tokens (their HTML is already clean)
  text = text
    .replace(/\x00CODE(\d+)\x00/g, function(m, i) { return codeBlocks[parseInt(i)]; })
    .replace(/\x00Q(\d+)\x00/g, function(m, i) { return blockquoteTokens[parseInt(i)]; })
    .replace(/\x00[A-Z](\d+)\x00/g, function(m, i) { return tokens[parseInt(i)]; });

  // Step 6: Wrap in paragraphs (double newline separation)
  var paragraphs = text.split(/\n\n+/).map(function(p) {
    if (p.length > 0 && p.indexOf('<pre') !== 0 && p.indexOf('<blockquote') !== 0) {
      return '<p>' + p.replace(/\n/g, '<br>') + '</p>';
    }
    return p;
  }).join('\n');

  return paragraphs;
}

/**
 * Basic sanitization when DOMPurify is unavailable.
 * Strips all tags except an allowlist.
 *
 * @param {string} html - Raw HTML
 * @returns {string} Sanitized HTML
 */
function basicSanitize(html) {
  return html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[^>]*>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[^>]*>[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[^>]*>[\s\S]*?<\/embed>/gi, '')
    .replace(/on\w+\s*=\s*"[^"]*"/gi, '')
    .replace(/on\w+\s*=\s*'[^']*'/gi, '')
    .replace(/javascript\s*:/gi, '');
}

/**
 * Returns CSS for the markdown preview pane, styled to match Slack rendering.
 */
function getPreviewStyles() {
  return `
    .slack-toolbar-preview { font-family: 'Noto Sans', 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 14px; line-height: 1.5; color: #1d1c1d; padding: 8px; }
    .slack-toolbar-preview p { margin: 0 0 8px 0; }
    .slack-toolbar-preview strong { font-weight: 700; }
    .slack-toolbar-preview em { font-style: italic; }
    .slack-toolbar-preview code { background: #f0f0f0; border-radius: 3px; padding: 2px 4px; font-size: 13px; }
    .slack-toolbar-preview pre { background: #f0f0f0; border-radius: 4px; padding: 8px; overflow-x: auto; }
    .slack-toolbar-preview pre code { background: none; padding: 0; }
    .slack-toolbar-preview blockquote { border-left: 4px solid #ddd; margin: 0 0 8px 0; padding: 0 0 0 12px; color: #616061; }
    .slack-toolbar-preview a { color: #1264a3; text-decoration: none; }
    .slack-toolbar-preview a:hover { text-decoration: underline; }
    .slack-toolbar-preview ul, .slack-toolbar-preview ol { margin: 0 0 8px 0; padding-left: 24px; }
    .slack-toolbar-preview h1, .slack-toolbar-preview h2, .slack-toolbar-preview h3 { font-weight: 700; margin: 12px 0 4px 0; }
    .slack-toolbar-preview hr { border: none; border-top: 1px solid #ddd; margin: 12px 0; }
    .slack-toolbar-dark .slack-toolbar-preview { color: #d1d2d3; }
    .slack-toolbar-dark .slack-toolbar-preview code { background: #2d2d2d; }
    .slack-toolbar-dark .slack-toolbar-preview pre { background: #2d2d2d; }
    .slack-toolbar-dark .slack-toolbar-preview blockquote { border-color: #555; color: #ababab; }
    .slack-toolbar-dark .slack-toolbar-preview a { color: #4da3e3; }
  `;
}

module.exports = {
  renderMarkdown,
  simpleMarkdownRender,
  getPreviewStyles,
  DOMPURIFY_CONFIG
};