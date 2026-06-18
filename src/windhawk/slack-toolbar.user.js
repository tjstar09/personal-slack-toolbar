// ==UserScript==
// @name         Slack Toolbar Composer
// @namespace    personal-slack-toolbar
// @version      0.1.0
// @description  Floating taskbar hotkey → message composer popup with markdown preview + document sinks
// @author       personal-slack-toolbar
// @match        https://app.slack.com/*
// ==/UserScript==
//
// Windhawk metadata:
// #windhawk_key: slack-toolbar-main

(function () {
  'use strict';

  // ─── Module Imports (bundled at build time, resolved as globals at runtime) ───
  const { loadConfig, saveConfig, getActiveProfile } = require('../modules/config');
  const { renderMarkdown, getPreviewStyles } = require('../modules/markdown');
  const { registerSink, getSink, submitToSink, listSinks } = require('../modules/sinks/sink-registry');
  const LocalMdSink = require('../modules/sinks/local-md-sink');
  const { initializeIndex, indexMessage, searchMessages, pruneOldShards } = require('../modules/search');

  // ─── State ───
  let config = null;
  let profile = null;
  let overlayEl = null;
  let composerInitialized = false;

  // ─── Slack DOM Selectors (with fallbacks) ───
  const SELECTORS = {
    channelName: [
      '[data-qa="channel_header_channel_name"]',
      '.p-channel_header__name',
      '#channel-header'
    ],
    messageComposer: [
      'div[data-qa="message_composer_textarea"]',
      'div[contenteditable="true"][data-qa="message_composer_textarea"]',
      '.ql-editor'
    ],
    channelSidebar: [
      'div[data-qa="channel_sidebar"]',
      '.p-channel_sidebar'
    ]
  };

  // ─── Helpers ───
  /** Fuzzy querySelector with fallback array. */
  function qs(selectors) {
    const list = Array.isArray(selectors) ? selectors : [selectors];
    for (const sel of list) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return null;
  }

  /** Gets the current Slack channel name from the DOM. */
  function getCurrentChannel() {
    const el = qs(SELECTORS.channelName);
    if (el) return el.textContent.trim().replace(/^#/, '');
    return 'unknown';
  }

  /** Detects Slack's theme (light/dark) by inspecting CSS variables. */
  function detectTheme() {
    const body = document.body;
    const bg = getComputedStyle(body).getPropertyValue('--sk_primary_background').trim();
    return bg && (bg === '#1d1c1d' || bg.startsWith('#1d')) ? 'dark' : 'light';
  }

  // ─── Composer Overlay UI ───
  function buildComposerOverlay() {
    const theme = detectTheme();
    const isDark = theme === 'dark';
    const overlay = document.createElement('div');
    overlay.id = 'slack-toolbar-overlay';
    overlay.className = isDark ? 'slack-toolbar-dark' : '';
    overlay.innerHTML = `
      <div id="slack-toolbar-composer">
        <div id="slack-toolbar-header">
          <span id="slack-toolbar-title">New Message — #<span id="slack-toolbar-channel">${getCurrentChannel()}</span></span>
          <button id="slack-toolbar-close" title="Close (Esc)">×</button>
        </div>
        <div class="slack-toolbar-toolbar">
          <button data-cmd="bold" title="Bold"><strong>B</strong></button>
          <button data-cmd="italic" title="Italic"><em>I</em></button>
          <button data-cmd="code" title="Code">{ }</button>
          <button data-cmd="link" title="Link">🔗</button>
          <button data-cmd="list" title="List">•</button>
          <span class="slack-toolbar-separator"></span>
          <button id="slack-toolbar-attach" title="Attach file">📎</button>
          <label class="slack-toolbar-toggle-label">
            <input type="checkbox" id="slack-toolbar-preview-toggle" checked>
            Preview
          </label>
        </div>
        <div id="slack-toolbar-editor-area">
          <textarea id="slack-toolbar-textarea" placeholder="Type your message in markdown... (Ctrl+Enter to submit)"></textarea>
          <div id="slack-toolbar-preview" class="slack-toolbar-preview"></div>
        </div>
        <div id="slack-toolbar-attachments">
          <!-- Attachments appear here -->
        </div>
        <div id="slack-toolbar-footer">
          <span id="slack-toolbar-sink-label">Sink: <strong>${getActiveProfile(loadConfig()).sink.type}</strong></span>
          <div id="slack-toolbar-actions">
            <button id="slack-toolbar-cancel">Cancel</button>
            <button id="slack-toolbar-submit" class="primary">Submit</button>
          </div>
        </div>
      </div>
    `;

    // Inject styles
    const style = document.createElement('style');
    style.textContent = getPreviewStyles() + getOverlayStyles(isDark);
    document.head.appendChild(style);

    return overlay;
  }

  /** Overlay-specific CSS. */
  function getOverlayStyles(isDark) {
    const bg = isDark ? '#1d1c1d' : '#ffffff';
    const text = isDark ? '#d1d2d3' : '#1d1c1d';
    const border = isDark ? '#424242' : '#e0e0e0';
    const inputBg = isDark ? '#222222' : '#f8f8f8';
    const accent = '#1264a3';

    return `
      #slack-toolbar-overlay {
        position: fixed; top: 0; left: 0; width: 100%; height: 100%;
        z-index: 999999; display: none;
        background: rgba(0,0,0,0.4);
        font-family: 'Noto Sans', 'Helvetica Neue', Helvetica, Arial, sans-serif;
        font-size: 14px;
      }
      #slack-toolbar-composer {
        position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
        width: 640px; max-width: 90vw;
        background: ${bg}; color: ${text};
        border-radius: 8px; box-shadow: 0 8px 32px rgba(0,0,0,0.3);
        border: 1px solid ${border};
        display: flex; flex-direction: column;
        max-height: 80vh;
      }
      #slack-toolbar-header {
        display: flex; align-items: center; justify-content: space-between;
        padding: 12px 16px; border-bottom: 1px solid ${border};
      }
      #slack-toolbar-title { font-weight: 600; font-size: 15px; }
      #slack-toolbar-close {
        background: none; border: none; color: ${text}; font-size: 20px;
        cursor: pointer; padding: 0 4px; opacity: 0.6;
      }
      #slack-toolbar-close:hover { opacity: 1; }
      .slack-toolbar-toolbar {
        display: flex; align-items: center; gap: 4px;
        padding: 6px 16px; border-bottom: 1px solid ${border};
        flex-wrap: wrap;
      }
      .slack-toolbar-toolbar button {
        background: none; border: 1px solid transparent; border-radius: 4px;
        cursor: pointer; padding: 4px 8px; font-size: 13px; color: ${text};
      }
      .slack-toolbar-toolbar button:hover { background: ${inputBg}; border-color: ${border}; }
      .slack-toolbar-separator { width: 1px; height: 20px; background: ${border}; margin: 0 4px; }
      .slack-toolbar-toggle-label { margin-left: auto; font-size: 12px; color: ${text}; cursor: pointer; }
      #slack-toolbar-editor-area {
        display: flex; gap: 8px; padding: 8px 16px;
        min-height: 120px; flex: 1;
      }
      #slack-toolbar-textarea {
        flex: 1; resize: none; border: 1px solid ${border}; border-radius: 4px;
        padding: 8px; font-size: 14px; font-family: 'Noto Sans', monospace;
        background: ${inputBg}; color: ${text}; min-height: 100px;
      }
      #slack-toolbar-textarea:focus { outline: none; border-color: ${accent}; }
      #slack-toolbar-preview {
        flex: 1; min-height: 100px; max-height: 300px; overflow-y: auto;
      }
      #slack-toolbar-attachments {
        padding: 4px 16px; font-size: 12px; color: ${text}; opacity: 0.7;
      }
      #slack-toolbar-footer {
        display: flex; align-items: center; justify-content: space-between;
        padding: 10px 16px; border-top: 1px solid ${border};
      }
      #slack-toolbar-sink-label { font-size: 12px; color: ${text}; opacity: 0.7; }
      #slack-toolbar-actions { display: flex; gap: 8px; }
      #slack-toolbar-cancel, #slack-toolbar-submit {
        padding: 6px 16px; border-radius: 4px; cursor: pointer; font-size: 13px;
        border: 1px solid ${border}; background: ${inputBg}; color: ${text};
      }
      #slack-toolbar-submit.primary {
        background: ${accent}; color: #fff; border-color: ${accent}; font-weight: 600;
      }
      #slack-toolbar-submit.primary:hover { opacity: 0.9; }
    `;
  }

  // ─── Composer Logic ───
  function initComposerEvents() {
    const textarea = document.getElementById('slack-toolbar-textarea');
    const preview = document.getElementById('slack-toolbar-preview');
    const previewToggle = document.getElementById('slack-toolbar-preview-toggle');
    const submitBtn = document.getElementById('slack-toolbar-submit');
    const cancelBtn = document.getElementById('slack-toolbar-cancel');
    const closeBtn = document.getElementById('slack-toolbar-close');
    const attachBtn = document.getElementById('slack-toolbar-attach');
    const channelEl = document.getElementById('slack-toolbar-channel');

    if (!textarea || !preview) return;

    const attachments = [];

    // Live preview on input
    textarea.addEventListener('input', () => {
      if (previewToggle && previewToggle.checked) {
        preview.innerHTML = renderMarkdown(textarea.value);
      }
    });

    // Preview toggle
    if (previewToggle) {
      previewToggle.addEventListener('change', () => {
        preview.style.display = previewToggle.checked ? 'block' : 'none';
        if (previewToggle.checked) {
          preview.innerHTML = renderMarkdown(textarea.value);
        }
      });
    }

    // Format toolbar buttons
    document.querySelectorAll('.slack-toolbar-toolbar button[data-cmd]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cmd = btn.dataset.cmd;
        insertFormatting(textarea, cmd);
      });
    });

    // Close/Cancel handlers
    const hideOverlay = () => {
      overlayEl.style.display = 'none';
    };
    if (closeBtn) closeBtn.addEventListener('click', hideOverlay);
    if (cancelBtn) cancelBtn.addEventListener('click', hideOverlay);

    // Keyboard shortcuts
    textarea.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        hideOverlay();
      }
      if (e.ctrlKey && e.key === 'Enter') {
        e.preventDefault();
        submitMessage();
      }
    });

    // Attachment button
    if (attachBtn) {
      attachBtn.addEventListener('click', async () => {
        // Use the File System Access API if available
        try {
          const [fileHandle] = await window.showOpenFilePicker({
            types: [
              { description: 'Images & PDFs', accept: { 'image/*': ['.png', '.jpg', '.jpeg', '.gif'], 'application/pdf': ['.pdf'] } }
            ],
            multiple: false
          });
          const file = await fileHandle.getFile();
          attachments.push({ name: file.name, path: file.name, size: file.size, handle: fileHandle });
          updateAttachmentsUI(attachments);
        } catch (e) {
          // User cancelled or API not available
          console.log('[SlackToolbar] File picker cancelled or unavailable.');
        }
      });
    }

    // Submit handler
    if (submitBtn) {
      submitBtn.addEventListener('click', submitMessage);
    }

    // Update channel name periodically
    if (channelEl) {
      setInterval(() => {
        channelEl.textContent = getCurrentChannel();
      }, 5000);
    }
  }

  /** Inserts markdown formatting at cursor position or wraps selection. */
  function insertFormatting(textarea, cmd) {
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    const selected = text.substring(start, end);

    const wrappers = {
      bold: ['**', '**'],
      italic: ['*', '*'],
      code: ['`', '`'],
      link: ['[', '](url)'],
      list: ['\n- ', '']
    };

    const [open, close] = wrappers[cmd] || ['', ''];
    const insertion = selected ? `${open}${selected}${close}` : `${open}${close}`;

    textarea.setRangeText(insertion, start, end, 'end');
    textarea.focus();
    textarea.dispatchEvent(new Event('input'));
  }

  /** Updates the attachments display area. */
  function updateAttachmentsUI(attachments) {
    const container = document.getElementById('slack-toolbar-attachments');
    if (!container) return;
    if (attachments.length === 0) {
      container.innerHTML = '';
      return;
    }
    container.innerHTML = attachments.map((a, i) =>
      `<span style="margin-right:8px;">📎 ${a.name} <button data-idx="${i}" style="background:none;border:none;cursor:pointer;color:red;padding:0 4px;">×</button></span>`
    ).join('');
    container.querySelectorAll('button[data-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        attachments.splice(parseInt(btn.dataset.idx), 1);
        updateAttachmentsUI(attachments);
      });
    });
  }

  /** Submits the current message to the configured sink. */
  async function submitMessage() {
    const textarea = document.getElementById('slack-toolbar-textarea');
    if (!textarea || !textarea.value.trim()) return;

    const content = textarea.value.trim();
    const channel = getCurrentChannel();
    const timestamp = new Date().toISOString();
    const sinkType = profile.sink.type;

    const metadata = {
      timestamp,
      channel,
      tags: [],
      attachments: [],
      filePath: profile.sink.config.filePath
    };

    // Attachments array from state
    const attachContainer = document.getElementById('slack-toolbar-attachments');
    if (attachContainer && attachContainer.children.length > 0) {
      metadata.attachments = Array.from(attachContainer.querySelectorAll('span'))
        .map(s => ({ name: s.textContent.replace('×', '').trim() }))
        .filter(a => a.name);
    }

    // Disable submit button during submission
    const submitBtn = document.getElementById('slack-toolbar-submit');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting...';
    }

    try {
      const result = await submitToSink(sinkType, content, metadata);

      if (result.success) {
        // Index the message for search
        indexMessage({
          timestamp,
          content_md: content,
          source_doc_id: sinkType,
          tags: metadata.tags
        });

        // Show success toast
        showToast('✅ Message saved', 'success');

        // Clear and hide
        textarea.value = '';
        document.getElementById('slack-toolbar-preview').innerHTML = '';
        updateAttachmentsUI([]);
        overlayEl.style.display = 'none';
      } else {
        showToast('❌ ' + result.message, 'error');
      }
    } catch (e) {
      showToast('❌ Submission failed: ' + e.message, 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit';
      }
    }
  }

  /** Shows a brief toast notification. */
  function showToast(message, type) {
    const existing = document.getElementById('slack-toolbar-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'slack-toolbar-toast';
    toast.textContent = message;
    toast.style.cssText = `
      position: fixed; bottom: 24px; right: 24px; z-index: 1000000;
      padding: 12px 20px; border-radius: 6px; font-size: 14px;
      background: ${type === 'error' ? '#e01e5a' : '#007a5a'};
      color: #fff; box-shadow: 0 4px 12px rgba(0,0,0,0.2);
      font-family: 'Noto Sans', Arial, sans-serif;
    `;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
  }

  // ─── Search Overlay ───
  function showSearchOverlay() {
    const existing = document.getElementById('slack-toolbar-search');
    if (existing) { existing.style.display = 'block'; return; }

    const isDark = detectTheme() === 'dark';
    const bg = isDark ? '#1d1c1d' : '#ffffff';
    const text = isDark ? '#d1d2d3' : '#1d1c1d';
    const border = isDark ? '#424242' : '#e0e0e0';

    const searchEl = document.createElement('div');
    searchEl.id = 'slack-toolbar-search';
    searchEl.innerHTML = `
      <div style="position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:${bg};color:${text};border:1px solid ${border};border-radius:8px;box-shadow:0 8px 32px rgba(0,0,0,0.3);width:500px;max-width:90vw;z-index:1000001;padding:16px;">
        <div style="display:flex;gap:8px;margin-bottom:12px;">
          <input id="slack-toolbar-search-input" type="text" placeholder="Search messages..." style="flex:1;padding:8px;border:1px solid ${border};border-radius:4px;font-size:14px;background:${isDark ? '#222' : '#f8f8f8'};color:${text};">
          <button id="slack-toolbar-search-close" style="background:none;border:none;color:${text};cursor:pointer;font-size:18px;">×</button>
        </div>
        <div id="slack-toolbar-search-results" style="max-height:300px;overflow-y:auto;font-size:13px;"></div>
      </div>
    `;
    document.body.appendChild(searchEl);

    const input = document.getElementById('slack-toolbar-search-input');
    const results = document.getElementById('slack-toolbar-search-results');
    const closeBtn = document.getElementById('slack-toolbar-search-close');

    if (closeBtn) closeBtn.addEventListener('click', () => { searchEl.remove(); });

    let debounceTimer;
    if (input) {
      input.focus();
      input.addEventListener('input', () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          const query = input.value.trim();
          if (query.length < 2) { results.innerHTML = ''; return; }
          const hits = searchMessages(query, { maxResults: profile?.search?.maxResults || 50, shardMonths: profile?.search?.shardMonths || 3 });
          if (hits.length === 0) {
            results.innerHTML = '<div style="padding:12px;color:${text};opacity:0.6;">No results found.</div>';
          } else {
            results.innerHTML = hits.map(h =>
              `<div style="padding:8px;border-bottom:1px solid ${border};cursor:pointer;" onclick="navigator.clipboard.writeText('${h.content_md.replace(/'/g, "\\'")}')">
                <div style="font-size:11px;opacity:0.6;">${h.timestamp} · ${h.source_doc_id} · [${h.shard}]</div>
                <div>${h.content_md.substring(0, 120)}${h.content_md.length > 120 ? '...' : ''}</div>
              </div>`
            ).join('');
          }
        }, 300);
      });
    }
  }

  // ─── Initialization ───
  function initialize() {
    if (composerInitialized) return;
    composerInitialized = true;

    // Load config
    config = loadConfig();
    profile = getActiveProfile(config);

    // Initialize search index
    initializeIndex();
    pruneOldShards(profile?.search?.shardMonths || 3);

    // Register sinks
    registerSink(LocalMdSink);
    // P2 sinks are auto-loaded at build time

    // Build and append composer overlay
    overlayEl = buildComposerOverlay();
    document.body.appendChild(overlayEl);

    // Initialize events
    initComposerEvents();

    // Listen for hotkey trigger from companion C# script
    if (typeof windhawk !== 'undefined' && windhawk.onMessage) {
      windhawk.onMessage((msg) => {
        if (msg === 'toggle-composer') {
          toggleComposer();
        } else if (msg === 'search') {
          showSearchOverlay();
        }
      });
    }

    console.log('[SlackToolbar] Initialized successfully.');
  }

  /** Toggles the composer overlay visibility. */
  function toggleComposer() {
    if (!overlayEl) return;
    if (overlayEl.style.display === 'none' || overlayEl.style.display === '') {
      overlayEl.style.display = 'block';
      // Focus textarea
      const textarea = document.getElementById('slack-toolbar-textarea');
      if (textarea) setTimeout(() => textarea.focus(), 100);
      // Update channel
      const channelEl = document.getElementById('slack-toolbar-channel');
      if (channelEl) channelEl.textContent = getCurrentChannel();
    } else {
      overlayEl.style.display = 'none';
    }
  }

  // ─── Entry Point ───
  // Wait for DOM to be ready (Slack is a SPA, so wait for body)
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }

})();