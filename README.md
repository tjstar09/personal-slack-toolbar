# Personal Slack Toolbar

A Windhawk script injection for Slack Desktop (Windows) that provides a floating taskbar hotkey → message composer popup with markdown preview + attachments → configurable document sink with full-text search.

## Features (Phase 1)

- ✅ Global hotkey (configurable) toggles Slack focus and opens composer overlay
- ✅ Markdown composer with live preview (bold, italic, code, links, lists, blockquotes)
- ✅ Attachment file picker (images, PDFs)
- ✅ Submissions appended to local `.md` file
- ✅ Full-text search across all submissions (FTS5)
- ✅ Configurable via `windhawk.storage`

## Architecture

```
┌──────────────────────────────────────────────┐
│  Windhawk JS (injected into Slack renderer)   │
│  ┌──────────┐  ┌──────────┐  ┌────────────┐ │
│  │ Composer │  │ Markdown │  │  Search    │ │
│  │ Overlay  │  │ Preview  │  │  Index     │ │
│  └────┬─────┘  └──────────┘  └─────┬──────┘ │
│       │                             │        │
│  ┌────▼─────────────────────────────▼──────┐ │
│  │         Sink Registry                    │ │
│  │  ┌──────────┐  ┌──────┐  ┌──────────┐   │ │
│  │  │ Local .md│  │ Drive│  │  .docx   │   │ │
│  │  │ (P1)     │  │(P2)  │  │  (P2)    │   │ │
│  │  └────┬─────┘  └──────┘  └──────────┘   │ │
│  └───────┼──────────────────────────────────┘ │
└──────────┼────────────────────────────────────┘
           │
┌──────────▼────────────────────────────────────┐
│  Companion C# Script (Windhawk)               │
│  - Global hotkey registration                 │
│  - File I/O bridge for .md append             │
└───────────────────────────────────────────────┘
```

## Installation

1. Install [Windhawk](https://windhawk.net)
2. Copy `slack-toolbar.user.js` and `slack-toolbar.companion.cs` to `%USERPROFILE%\Documents\Windhawk\Scripts\`
3. In Windhawk, enable both scripts
4. Restart Slack Desktop
5. Press **Win+Shift+S** (default) to open the composer

## Configuration

Edit the config blob in Windhawk's settings UI or modify `templates/.windhawkrc` and import it.

## Phase 1 Status

| Component | Status |
|---|---|
| F1: Floating Taskbar Button | ✅ |
| F2: Message Composer Popup | ✅ |
| F3: Markdown Preview | ✅ |
| F4: Document Sink (local .md) | ✅ |
| F5: Search | ✅ |
| F6: Local Index | ✅ |

## License

MIT