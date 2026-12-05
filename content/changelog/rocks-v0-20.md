---
title: WolfStar.rocks v0.20.0
description: Preview the redesigned dashboard, member verification, and search in the Reports review queue.
date: 2026-12-05
kind: new
---

This entry covers changes planned for v0.20.0. Follow the [release pull request](https://github.com/wolfstar-project/wolfstar.rocks/pull/616) for rollout status.

### New

- **Onboarding.** Create, edit and reorder verification stages. See what prevents a stage from running, and post or move the verification message from the dashboard. A Captcha stage is available when it is configured for the verification page.
- **Reports.** Search the review queue, open a report's details, and turn the module on or off from its settings.
- **Server settings.** Choose the server's time format and how WolfStar sends responses that only the command user can see.

### Improved

- **Dashboard redesign.** A Mana UI layout keeps the server rail and searchable sidebar beside the main panel. Module categories can collapse, and pins and shortcuts stay with each server. Member, role and channel pickers use a similar layout. On phones, settings open one page at a time and dialogs fit the screen.
- **Appeals.** The review queue distinguishes decided appeals, and sorting makes them easier to find.
- **Experimental event logs.** Only servers in the experiment can enable the new layout.

### Fixed

- Bulk message deletion appears alongside the other message events. Undo and one-off moderation cases are displayed correctly, and case badges are no longer clipped.
- Some server reads no longer stay cached for up to 41 days; the cache now expires after an hour.

### Removed from the dashboard

- The Social section no longer lets you add X subscriptions. Existing X subscriptions remain listed.

See the [release preview](/blog/wolfstar-v7-2-and-rocks-v0-20) for the bot changes and how they fit with the dashboard update.
