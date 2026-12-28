# Claude Usage Tracker privacy notice

The extension displays usage information for your signed-in Claude workspace. It sends requests to claude.ai for workspace and usage details. The browser attaches the existing session cookie. The extension does not read the cookie value or ask you for a token.

When ordinary usage fields are empty, the extension can inspect a copy of Claude chat completion or retry responses in the browser. It scans the response stream for limit events and checks JSON errors for limits. It does not read your outgoing prompt body. Only the workspace ID, usage fractions and reset times are forwarded by the fallback to the extension. Chat text is neither saved by the tracker nor sent to its developer.

Chrome local extension storage holds preferences, workspace identifiers and names, the latest usage reading, reset timestamps and temporary retry information. Cache freshness controls reuse of a reading. It does not guarantee automatic deletion at that time.

History is off by default. If enabled, it records percentages, observation and reset times for the selected workspace. Choose 24 hours, 7 days or 30 days. Older entries are removed when history is read or recorded, so they can remain while the extension is idle. Reducing the retention period trims saved history. Clearing history leaves the current reading intact and allows future collection. Disabling history, changing the workspace selection or clearing the organization cache removes the saved series.

Toolbar alerts are optional. The tracker has no analytics service and does not sell usage data or send it to advertising services. Claude processes requests under its own policies.

For questions, use the [project issue tracker](https://github.com/sshnox/Claude-Usage-Tracker-v2.1.0/issues). Keep session cookies, chat content and personal details out of public reports.
