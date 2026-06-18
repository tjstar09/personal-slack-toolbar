# Claude Memory File — Personal Slack Toolbar

## Domain Context
- Project: Windhawk JS/C# injection into Slack Desktop (Electron) on Windows 10/11
- Windhawk JS scripts run in Slack's renderer process (Chromium) with `window`/`document` access but NO Node.js APIs
- Windhawk C# scripts run via Roslyn scripting with access to Win32 APIs (hotkeys, file I/O)
- Communication: JS ↔ C# via Windhawk's IPC mechanism (`windhawk.callScriptFunction`)

## Architecture Decisions

| # | Decision | Rationale |
|---|---|---|
| 1 | Composer as injected HTML overlay in Slack renderer, not separate window | Avoids IPC complexity; reuses existing BrowserWindow |
| 2 | C# companion for hotkey + file I/O | Windhawk JS lacks Win32 API access and arbitrary file write |
| 3 | Search via SQLite FTS5 in windhawk.storage | Only persistent storage available to JS; no external DB needed |
| 4 | Google Drive/DOCX sinks deferred to P2 | OAuth callback and OpenXML dependency are non-trivial |

## Codegen Conventions
- ES2020 target; no external npm packages at runtime (all dependencies bundled inline)
- JSDoc on all exported module functions
- Sink pattern: interface `ISink { name, submit(content, metadata) }` with registry
- Config stored as JSON in windhawk.storage key `slack-toolbar-config`
- DOM selectors use data-qa attributes with fallback patterns

## File Map
```
src/windhawk/slack-toolbar.user.js      — Main entry: injection, hotkey relay, overlays
src/windhawk/slack-toolbar.companion.cs  — C#: global hotkey, file I/O bridge
src/modules/config.js                    — Config schema + windhawk.storage CRUD
src/modules/markdown.js                  — marked + DOMPurify wrapper
src/modules/search.js                    — FTS5 index + monthly shard rotation
src/modules/sinks/sink-registry.js       — ISink interface + registry
src/modules/sinks/local-md-sink.js       — Append to .md via C# bridge
src/modules/sinks/google-drive-sink.js   — STUB (P2)
src/modules/sinks/local-docx-sink.js     — STUB (P2)
src/ui/composer.html                     — Inline overlay template
```

## Future Extensions (P2+)
- E1: Notebook/Section hierarchy in config
- E2: `@notebook/section` routing
- E3: `[[msgId]]` reference links + backlinks
- E4: Multi-sink mirroring
- E5: Offline queue with retry