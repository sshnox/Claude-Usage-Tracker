# Claude Usage Tracker

See how much Claude usage you have left without leaving your chat. The extension shows **percentage used** and reset countdowns below the composer. It uses the Claude session already open in Chrome.

[**Download v3.0.0**](https://github.com/sshnox/Claude-Usage-Tracker-v2.1.0/releases/download/v3.0.0/claude-usage-tracker-v3.0.0.zip) · [Changes](CHANGELOG.md) · [Privacy](PRIVACY.md) · [Report an issue](https://github.com/sshnox/Claude-Usage-Tracker-v2.1.0/issues)

![Dark theme with three sample usage windows](docs/screenshots/preview-paid.png)

[Light theme with two sample windows](docs/screenshots/preview-free.png) · Both previews use synthetic readings.

## Get started

1. Extract the extension ZIP. If you downloaded a GitHub source archive, open the extracted project and locate `src`.
2. Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select the folder containing `manifest.json`.
3. Sign in to [Claude](https://claude.ai) and reload any open chats. If Claude returns empty usage fields, send a message and wait for the reply.

To upgrade an unpacked installation, replace the files in the same folder, reload the extension and refresh Claude. Keep only one copy enabled.

## Read your limits

| Indicator | Meaning |
| --- | --- |
| 5-hour | Usage in the reported session window |
| Weekly | Overall weekly allowance used |
| Opus | Separate weekly Opus allowance, when reported |
| Clock | Time until reset. Hover for the local date and time. |

The bars turn amber at 70% and red at 90% by default. Adjust colors, thresholds, the 10–600 second refresh interval and Opus visibility in Settings. Collapse the widget with the arrow. Hover the background to see the workspace and last reading.

Automatic workspace selection prefers the first chat-capable organization. Choose a workspace in Settings to pin it across tabs. After changing accounts, refresh manually. Free accounts may only supply readings with chat replies. Refreshing alone cannot produce a new chat reading.

## Usage insights

Open the toolbar popup to compare weekly usage with time elapsed in a seven-day window. The comparison assumes a seven-day period ending at the reported reset.

- **Local history** is off by default. Settings offers 24 hours, 7 days or 30 days. The extension stores the last observation per five-minute interval, including the workspace ID, timestamps, reset times and percentages. It trims expired records when recording or reading history. Switching workspaces, clearing the organization cache or disabling history removes the saved series. Clear history keeps collection enabled.
- **Estimates** use the recent change in percentage points per hour. They require at least three readings spanning 30 minutes for session usage or two hours for weekly usage, without a reset or a drop in usage. The latest reading must be within 30 minutes. The popup only estimates a time to the limit if the current pace reaches it before reset. Changes in activity can make estimates inaccurate.
- **Toolbar alerts** are off by default. On fresh readings the badge shows the highest visible percentage at or above your warning threshold. It turns red at the danger threshold. A green New badge marks a detected reset after a warning when no other visible limit is high. The badge reflects the latest observation and can be stale while Claude is idle. No additional polling or desktop notification permission is used.

## Troubleshooting

- **No widget** — Reload the extension and chat tab, then check that the composer is visible and site access is enabled.
- **Missing limit** — The tracker hides unreported limits. Check the Opus setting and workspace selection.
- **Stale reading** — Check the time of the last reading. A rate limit or connection failure may temporarily delay updates. On Free accounts, wait for the next reply.
- **No estimate** — Enable local history and allow enough observations in the current reset window. A forecast is only displayed if usage could reach the limit before reset.

## Development

The Manifest V3 extension runs directly from `src/` with no runtime dependencies. To run regression tests and produce a versioned archive, use Node.js 24, Python 3 and Bash.

```bash
git clone https://github.com/sshnox/Claude-Usage-Tracker-v2.1.0.git
cd Claude-Usage-Tracker-v2.1.0
node --test
bash scripts/build.sh
(cd dist && sha256sum -c claude-usage-tracker-v3.0.0.zip.sha256)
```

The ZIP has `manifest.json` at its root. Build output goes to `dist/`. With Google Chrome installed, run `bash scripts/previews.sh` to render light, dark and narrow examples with synthetic readings. Set `CHROME_BIN` to choose a different Chrome executable. The preview harness uses the widget code with a simulated composer. It does not sign in or make requests to Claude.

See [contributing](CONTRIBUTING.md). The tracker relies on internal Claude endpoints that can change. It is independent of Anthropic and does not increase usage limits.

## License

MIT. See [LICENSE](LICENSE).

## Credits

- Inspired by [@hamed-elfayome's macOS menu-bar app](https://github.com/hamed-elfayome/Claude-Usage-Tracker).
- Thanks to everyone who's filed issues and PRs.
