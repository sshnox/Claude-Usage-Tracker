# Chrome Web Store submission draft

**Name**  Claude Usage Tracker

**Summary**  See Claude usage limits and reset countdowns below the chat composer, with optional local history and toolbar alerts.

## Description

Check your available Claude usage without leaving your conversation. Compact bars show how much of each reported allowance you have used. Hover over a countdown for the local reset time, or collapse the bars to a single line.

- See session, weekly and Opus usage when Claude supplies those limits.
- Choose a workspace and adjust warning thresholds and colors.
- Compare weekly usage with the time elapsed in the toolbar popup.
- Turn on local history for trends and estimates, or leave it off.
- Enable toolbar warnings to see high usage at a glance.

Sign in to claude.ai in the same Chrome profile. Some accounts only report usage after a chat reply. Estimates depend on recent activity and can change. This extension does not increase usage limits.

Independent community project. Not affiliated with or endorsed by Anthropic.

## Reviewer notes

Single purpose — display usage limits and reset timing for the signed-in Claude workspace.

- Storage keeps preferences, the latest usage snapshot, workspace details, cooldown and optional history in the browser profile.
- Access to claude.ai lets the widget render below the composer and query workspace and usage data with the existing session. When the regular endpoint returns empty limits, a page script observes a copy of completion streams and JSON errors for limit information.
- No remote executable code, external analytics or developer-operated collection service. Review website content, account identifiers and usage data disclosures against the submitted build.
- To test, sign in, open a chat, wait for the widget, and send a message if prompted. Open the extension popup for pacing, then Settings for history and alerts.

## Submission checklist

1. Confirm Free and paid sessions, workspace changes, expired sessions, history deletion, threshold alerts and upgrades in a real Chrome profile.
2. Review the packaged ZIP and checksum. Use the 128 px icon from the extension. Review the sample-data previews and capture the actual installed widget and popup at 1280 × 800 without personal data.
3. Publish the privacy notice at a stable public URL and verify support links after merge. Complete dashboard disclosures and confirm developer contact details.
4. For a stable release, update both manifest version fields and changelog, rebuild, repeat tests and review the final ZIP before submission. The GitHub release is independent of store submission.
