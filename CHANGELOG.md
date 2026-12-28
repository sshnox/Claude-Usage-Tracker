# Changelog

All notable changes to this project will be documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project tries to follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [3.0.0-beta.1] - Preview

- Add weekly pacing, opt-in workspace history and conditional usage projections in the popup.
- Add optional warning, danger and reset indicators on the toolbar.

## [3.0.0-alpha.1] - Preview

- Add compact usage bars with local countdowns, reset tooltips and a collapsible summary.
- Hide unavailable limits, follow theme changes and support custom threshold colors.
- Open Settings via the service worker from the chat widget.

## [2.2.0] - Unreleased

- Read available Free usage windows from chat limit events when the usage endpoint returns empty limits.

- Share simultaneous usage requests and pause polling in hidden tabs.
- Respect rate limits, back off after temporary failures and clear misleading readings on errors.
- Let users pin a workspace across tabs. Keep existing display preferences and isolate cached usage by workspace.
- Fix zero-percent bars, zero thresholds and the popup refresh animation.
- Add dependency-free regression tests for the worker, popup and chat widget.

## [2.1.0] - 2026-07-13

### Changed
- **Halved the widget height.** Each meter is now a single line — label, percentage, and reset time together (e.g. "5-hour · 52% · 1h 51m left") with a thin 4px bar directly beneath. Removed the per-cell borders, padding boxes, and the separate reset-time row that made v2.0 taller than it needed to be.
- Tighter container: reduced outer padding, header margin, and vertical margins so the widget sits as a slim band below the composer, leaving more room for the conversation.
- Same compact treatment applied to the toolbar popup.

### Notes
- Behaviour unchanged — same data, same `data-key` hooks, same thresholds, Opus toggle, refresh, and theming.

## [2.0.0] - 2026-07-13

### Changed
- **Redesigned layout: the three usage meters now sit side by side in one parallel row** instead of stacked vertically. The widget's height is roughly a third of what it was, so it takes far less space below the composer.
- Each meter is now a compact bordered cell: label and percentage on top, a slim progress bar, and the reset time beneath.
- Reset text shortened for the tighter layout (e.g. "4h 31m left" instead of "resets in 4h 31m").
- Popup width widened slightly (300 → 360px) to give the three parallel meters room to breathe.
- Applied the same parallel layout to both the injected widget and the toolbar popup so they stay visually consistent.

### Notes
- No changes to permissions, data fetching, or the background service worker. Same `data-key` hooks, so behaviour (thresholds, Opus toggle, refresh, theming) is unchanged.

## [1.2.0] - 2026-04-20

### Fixed
- Widget below the composer rendered as unstyled plain HTML for some users. The shadow-DOM stylesheet is now inlined instead of linked externally, which was failing silently under strict CSPs.

### Changed
- `content.css` is no longer shipped as a separate file; it's embedded in `content.js`. Simpler, more reliable.
- Watch `<html>` class/attribute changes so widget recolors live when Claude's theme toggles.

## [1.1.0] - 2026-04-20

### Fixed
- Percentages were always 0% because the response field is `utilization`, not `utilization_pct`. Now reads both.

### Added
- Toolbar popup with the same three bars.
- Options page: refresh interval, warn/danger thresholds, Opus toggle, clear cached org.
- Shadow DOM isolation so page CSS can't leak in.
- Refresh-on-tab-focus.

### Changed
- Progress fill switched to Claude's native blue (matches Settings → Usage).
- Smarter error messages: "Not logged in", "API returned 5xx", etc.
- Bust org cache once on HTTP error before giving up (handles stale orgs on team accounts).

## [1.0.0] - 2026-04-20

Initial release. Three bars below the composer. Works with your existing Claude login.
