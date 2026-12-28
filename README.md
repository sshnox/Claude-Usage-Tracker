# Claude Usage Tracker

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-4285F4)](src/manifest.json)
[![No dependencies](https://img.shields.io/badge/dependencies-0-success)]()
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-blue.svg)](CONTRIBUTING.md)

A Chrome extension that puts your Claude.ai usage limits right below the chat composer. No API keys, no config, no pasted session tokens. If you're logged into Claude, it just works.

<p align="center">
  <img src="docs/screenshots/widget.png" alt="Widget preview (light)" width="100%">
</p>
<p align="center">
  <img src="docs/screenshots/widget-dark.png" alt="Widget preview (dark)" width="100%">
</p>

Up to three bars appear, depending on your available limits.

- **5-hour session** - how much of your current rolling window you've burned
- **Weekly** - overall weekly cap across all models
- **Weekly · Opus** - separate Opus allowance if you're on a plan that has one

The fill color is blue while you're fine, turns amber at 70%, red at 90%. Thresholds are configurable.

## Why I made this

I kept running into the weekly limit on Claude without realizing I was close. Claude's own settings page shows usage, but you have to navigate away from your chat to see it, which kind of defeats the point.

There's a great native macOS menu-bar app by [@hamed-elfayome](https://github.com/hamed-elfayome/Claude-Usage-Tracker) that does this outside the browser. I wanted the same info without leaving the tab, on any OS, with no session-key extraction. So, extension.

## Install

**Option 1: Load unpacked (any Chromium browser: Chrome, Edge, Brave, Arc, Opera)**

1. [Download the latest release zip](../../releases/latest) or clone this repo.
2. Unzip it. The files you need are in `src/` if you cloned, or at the top level if you downloaded the release zip.
3. Go to `chrome://extensions` in your browser.
4. Turn on **Developer mode** (top right corner).
5. Click **Load unpacked** and pick the folder with `manifest.json` inside it.
6. Open claude.ai. Done.

**Option 2: Build the release zip yourself**

```bash
git clone https://github.com/YOUR_USERNAME/claude-usage-tracker.git
cd claude-usage-tracker
./scripts/build.sh
# produces dist/claude-usage-tracker-vX.Y.Z.zip
```

I haven't published this to the Chrome Web Store yet. If there's interest I might; open an issue to nudge me.

## What it actually does

Every 60 seconds (configurable, 10-600s), the extension hits Claude's own internal usage endpoint:

```
GET https://claude.ai/api/organizations/{org_id}/usage
```

Your session cookie rides along automatically because the request goes to `claude.ai` from a context that has host permission for it. No cookies are ever read by the extension code.

The response comes back looking something like:

```json
{
  "five_hour":       { "utilization": 34, "resets_at": "2026-04-20T18:00:00Z" },
  "seven_day":       { "utilization": 72, "resets_at": "2026-04-24T04:00:00Z" },
  "seven_day_opus":  { "utilization": 93, "resets_at": "2026-04-26T12:00:00Z" }
}
```

The widget draws three bars. That's the whole trick.

The extension checks `GET /api/organizations` every five minutes while in use or on manual refresh. Automatic selection prefers the first chat-capable workspace. Select a specific workspace in Settings to track it across all tabs. If that workspace becomes unavailable, the extension shows an error and waits for you to choose another.

### Free accounts

When the usage endpoint returns empty limits, wait for the widget prompt and send a normal message. The widget and popup show the latest available 5-hour and weekly readings from Claude’s reply. Manual refresh cannot generate a new chat reading. Unavailable windows are hidden. If Claude omits limit information, the extension cannot estimate it.

## Usage insights (3.0.0-beta.1)

Open the toolbar popup to compare weekly usage with time elapsed in a seven-day window. The comparison assumes a seven-day period ending at the reported reset.

- **Local history** is off by default. Settings offers 24 hours, 7 days or 30 days. The extension stores the last observation per five-minute interval, including the workspace ID, timestamps, reset times and percentages. It trims expired records when recording or reading history. Switching workspaces, clearing the organization cache or disabling history removes the saved series. Clear history keeps collection enabled.
- **Estimates** use the recent change in percentage points per hour. They require at least three readings spanning 30 minutes for session usage or two hours for weekly usage, without a reset or a drop in usage. The latest reading must be within 30 minutes. The popup only estimates a time to the limit if the current pace reaches it before reset. Changes in activity can make estimates inaccurate.
- **Toolbar alerts** are off by default. On fresh readings the badge shows the highest visible percentage at or above your warning threshold. It turns red at the danger threshold. A green New badge marks a detected reset after a warning when no other visible limit is high. The badge reflects the latest observation and can be stale while Claude is idle. No additional polling or desktop notification permission is used.

## Slim bars

The compact widget shows the percentage used above each bar. Hover a countdown for its exact reset time or hover the widget background for the workspace and last reading. The chevron collapses the bars to a text summary until you expand them or reload the page. On narrow screens the bars stack. Set warning and danger colors under Settings, or choose **Use theme colors** to restore the defaults.

## Features

- Zero configuration. Sign in, extension works.
- Native-feeling UI. Blue bars match Claude's own settings page.
- Light and dark theme aware; follows `prefers-color-scheme` and Claude's own theme class.
- Shadow DOM isolation so Claude's CSS can't break the widget and vice versa.
- Toolbar popup with the same info for when you're not on claude.ai.
- Options page: refresh interval, warn/danger thresholds, Opus toggle.
- SPA-safe: re-mounts itself as you navigate between chats.
- Refreshes automatically when you tab back.
- No telemetry, no analytics, no third parties.

## Settings

Click the gear icon in the widget header (or right-click the toolbar icon → Options).

| Setting              | Default | Range     | Notes                                                |
| -------------------- | ------- | --------- | ---------------------------------------------------- |
| Refresh interval     | 60s     | 10-600s   | How often to poll the usage endpoint                 |
| Warning threshold    | 70%     | 0-100%    | Bars turn amber at or above                          |
| Danger threshold     | 90%     | 0-100%    | Bars turn red at or above                            |
| Show Opus bar        | on      | on/off    | Hide if your plan has no Opus allowance              |
| Workspace | Automatic | Available organizations | Applies to all tabs |
| Clear cached org     | button  | -         | Forces re-detection on the next fetch                 |

## Project layout

```
claude-usage-tracker/
├── src/                    # the extension itself (load this into Chrome)
│   ├── manifest.json
│   ├── background.js       # service worker: API calls, org caching
│   ├── shared.js           # defaults, messages and usage rendering
│   ├── content.js          # injects the widget into claude.ai
│   ├── popup.{html,css,js} # toolbar popup
│   ├── options.{html,css,js}
│   └── icons/
├── scripts/
│   └── build.sh            # zips src/ into dist/ with a version tag
├── docs/
│   └── screenshots/
├── .github/
│   ├── workflows/release.yml
│   └── ISSUE_TEMPLATE/
├── CHANGELOG.md
├── CONTRIBUTING.md
├── LICENSE
└── README.md
```

## Development

Run `node --test` with Node.js 20 or newer from the repository root. Tests use simulated Chrome APIs and Claude responses. No dependencies are required.

No build step, no npm, no framework. The whole extension is four JS files, two stylesheets, and two HTML files. Load them straight into Chrome and edit in place.

```bash
git clone https://github.com/YOUR_USERNAME/claude-usage-tracker.git
cd claude-usage-tracker
# Load src/ into chrome://extensions as unpacked
# Edit files, hit the reload button on the extension card, refresh claude.ai
```

To produce a release zip:

```bash
./scripts/build.sh
# writes dist/claude-usage-tracker-v<version>.zip
```

Version comes from `src/manifest.json`.

## Troubleshooting

**"Not logged in to Claude.ai"** - you're not signed in at claude.ai, or your session expired. Sign in and the widget will update on the next refresh (or hit the refresh icon).

**Widget doesn't appear below the composer** - give it a few seconds after the page loads; it waits for the composer to render. If it still doesn't show up after 30 seconds, open DevTools console and look for errors. File an issue with what you see.

**Missing bar** — Check whether your account reports that limit and whether Opus is enabled in Settings.

**Wrong organization** — Choose your workspace in Settings. After switching accounts, use manual refresh to recheck access immediately. Automatic selection does not follow the workspace open in each tab.

**Toolbar popup works but in-page widget is broken** - this was a bug in v1.0-1.1 where the content stylesheet didn't load into the shadow root. Update to v1.2+.

## Privacy

When the usage endpoint reports empty limits, a page script observes a copy of Claude completion and retry response streams. It scans for message-limit events and checks JSON errors for limits. The extension does not read request bodies or save chat text. Only the workspace ID, usage fractions and reset timestamps cross from the page to the extension for this fallback.

Everything stays local:

- No network requests outside `claude.ai`.
- No analytics, no tracking, no telemetry.
- No third-party servers.
- No session cookies are read by extension code - the browser carries your existing cookie on requests the same way it does for any normal page load.

Chrome local storage holds settings, workspace details, the latest usage snapshot and retry timing. Automatic reads reuse a snapshot for up to 30 seconds or your refresh interval, whichever is shorter. Clearing the organization cache removes the snapshot and workspace details while preserving your settings.

Permissions the extension requests:

- `storage` - to save your settings.
- `host_permissions` for `https://claude.ai/*` - to call the usage endpoint.

That's it. No `<all_urls>`, no `tabs`, no `cookies`, no `webRequest`.

## Contributing

Bug reports, feature ideas, and PRs all welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

Small asks:

- If it's a bug, please include your browser (Chrome/Edge/Brave/etc.) and version, and what you see in the DevTools console.
- If it's a feature, say what problem it solves before what you want built.

## Disclaimer

Not affiliated with, endorsed by, or sponsored by Anthropic. "Claude" is a trademark of Anthropic PBC. This extension uses undocumented endpoints on claude.ai that can change or break at any time. If that happens, open an issue.

## License

MIT. See [LICENSE](LICENSE).

## Credits

- Inspired by [@hamed-elfayome's macOS menu-bar app](https://github.com/hamed-elfayome/Claude-Usage-Tracker).
- Thanks to everyone who's filed issues and PRs.

---

If this saved you from blowing past a weekly limit mid-sprint, a star on the repo goes a long way. Tell a friend who lives in Claude. Open an issue if it breaks.
