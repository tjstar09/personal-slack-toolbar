# Architecture — Personal Slack Toolbar

## Overview

```
┌─────────────────────────────────────────────────────────────┐
│                    Slack Desktop (Electron)                   │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │              Renderer Process (Chromium)                 │ │
│  │                                                          │ │
│  │  ┌──────────────┐  ┌──────────────┐  ┌───────────────┐ │ │
│  │  │ Composer UI  │  │ Markdown     │  │ Search Index  │ │ │
│  │  │ (HTML/CSS)   │◄─│ Render       │  │ (windhawk.   │ │ │
│  │  │              │  │ (marked +    │  │  storage)     │ │ │
│  │  │              │  │  DOMPurify)  │  │               │ │ │
│  │  └──────┬───────┘  └──────────────┘  └───────┬───────┘ │ │
│  │         │                                     │         │ │
│  │  ┌──────▼─────────────────────────────────────▼───────┐ │ │
│  │  │              Sink Registry                          │ │ │
│  │  │  LocalMdSink(p1) | GoogleDriveSink(p2) | DocxSink  │ │ │
│  │  │                  (p2)                               │ │ │
│  │  └──────┬──────────────────────────────────────────────┘ │ │
│  └─────────┼────────────────────────────────────────────────┘ │
└────────────┼──────────────────────────────────────────────────┘
             │ Windhawk.callScriptFunction (IPC)
┌────────────▼──────────────────────────────────────────────────┐
│  Companion C# Process (Windhawk EasyHook)                      │
│  ┌──────────────────┐  ┌───────────────────────────────┐      │
│  │ Global Hotkey    │  │ File I/O Bridge               │      │
│  │ (Win+Shift+S)   │  │ (append to .md, create dirs)  │      │
│  └──────────────────┘  └───────────────────────────────┘      │
└───────────────────────────────────────────────────────────────┘
```

## Component Interactions

### Startup Flow
1. Windhawk injects `slack-toolbar.user.js` into Slack's renderer process
2. Script calls `windhawk.getConfig()` to load config from SQLite storage
3. Script detects current Slack channel via DOM querySelector
4. `slack-toolbar.companion.cs` registers the global hotkey via Win32 `RegisterHotKey`
5. Composer overlay DOM elements are created but hidden until triggered

### Submission Flow
1. User presses Win+Shift+S → C# hotkey fires → brings Slack to foreground → triggers JS callback
2. Composer overlay becomes visible
3. User types markdown, adds attachments (optional)
4. User clicks Submit
5. JS reads composer content, renders preview for confirmation
6. If sink is `local-md`: JS calls `windhawk.callScriptFunction("companion", "appendToFile", [filePath, content])`
7. C# receives IPC, appends content to .md file, returns success/error
8. JS shows toast notification, hides composer
9. Search index is updated with new entry (FTS5)

### Search Flow
1. User activates search overlay (hotkey or UI button)
2. JS queries `windhawk.storage` with FTS5 MATCH syntax
3. Results sorted by timestamp DESC, limited by config
4. Clicking result opens the source .md file (via shell `start` command from C#)

## Key Design Decisions

### Why Injected Overlay Instead of Separate Window?
- No Windhawk IPC needed for UI state
- Reuses Slack's existing Electron window
- Avoids window management complexity (Z-order, focus, DPI)

### Why C# Companion for Hotkeys & File I/O?
- Windhawk JS runs in browser sandbox — no Win32 API access
- `RegisterHotKey` requires HWND context; C# EasyHook provides that
- File system access beyond `windhawk.storage` requires native code

### Why FTS5 Over LIKE Queries?
- FTS5 supports relevance ranking, prefix queries, stemming
- `windhawk.storage` uses SQLite internally — FTS5 is available
- Fallback: `LIKE '%term%'` if FTS5 table creation fails

## Data Model

### Config (windhawk.storage key: `slack-toolbar-config`)
```json
{
  "version": 1,
  "activeProfile": "default",
  "profiles": { ... }
}
```

### Search Index (windhawk.storage table: `messages_YYYYMM`)
```sql
CREATE VIRTUAL TABLE messages_202606 USING fts5(
  id, timestamp, content_md, source_doc_id, tags
);
```

### .md File Format
```markdown
# Personal Slack Toolbar Notes

---

## 2026-06-18 23:15:00
**Channel:** #general  
**Tags:** idea, feature

Content here with **markdown** formatting.

---
```

## Extension Points (Phase 2+)
- **Sink Registry**: Implement `ISink` interface → register new sink type
- **Notebook/Section Config**: Extend profile JSON with `notebook_registry`
- **@-Mention Routing**: Pre-submit parser hook in submission pipeline
- **Reference Linking**: Post-render transform for `[[msgId]]` patterns
- **Offline Queue**: Submission interceptor that queues to windhawk.storage