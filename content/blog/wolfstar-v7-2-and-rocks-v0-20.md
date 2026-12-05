---
title: A better first day on Discord
description: Preview guided server setup in WolfStar v7.2.0 and member verification in the WolfStar.rocks v0.20.0 dashboard.
date: 2026-12-05
category: Announcement
image: /assets/blog/wolfstar-v7-2-and-rocks-v0-20.jpg
tags:
    - wolfstar
    - dashboard
    - onboarding
authors:
    - name: RedStar
      username: RedStar071
      to: https://x.com/redstar071
---

Inviting a moderation bot and getting it ready are two different things. So are setting up the bot and deciding what new members must do when they join. WolfStar v7.2.0 and WolfStar.rocks v0.20.0 give those jobs a place of their own: guided setup in Discord, and member verification in the dashboard.

This is a release preview, not a rollout notice. The changes below are in the projects' development branches; the version numbers refer to the planned releases.

## WolfStar v7.2.0: set up the bot in Discord

![WolfStar v7.2.0 card: Set up in Discord, with a Phosphor chat icon over red particles.](/assets/blog/wolfstar-v7-2-and-rocks-v0-20/discord-setup.jpg)

After you invite WolfStar to a new server, its setup message can take you straight to the first choices. You can also run `/setup` yourself. Pick modules, channels, roles and a language from a private panel, then review everything before you save. Nothing changes until you choose **Finish setup**.

The bot also redraws the profiles shown by `/whois`. In event logs, it names who made a change when Discord's audit log lets it do so, and explains why WolfStar deleted a message when it has a reason to report.

## WolfStar.rocks v0.20.0: decide how members join

![WolfStar.rocks v0.20.0 card: Welcome new members, with a Phosphor browser icon over red particles.](/assets/blog/wolfstar-v7-2-and-rocks-v0-20/member-verification.jpg)

Open **Onboarding** in the [dashboard](/app) to choose which stages a new member must pass. Add and reorder stages, choose what happens when someone passes, and see what is blocking a stage before you turn it on. You can post or move the verification message from the same page. This is WolfStar's Onboarding module; it does not replace Discord's onboarding.

The dashboard groups the sidebar by module category, makes role and channel pickers easier to scan, and gives moderators search and details in the Reports review queue. It also makes an appeal's decision easier to spot in its queue.

## Before you update

You can't add new X subscriptions from the dashboard in v0.20.0. Existing subscriptions stay listed, and Staryl's Discord commands are unchanged by this dashboard update. The experimental event-log layout is available only to servers in the experiment.

Read the [WolfStar.rocks v0.20.0 changelog](/changelog#rocks-v0-20) for the web changes. If you have feedback on setup or verification, tell us in the [support server](https://join.wolfstar.rocks).
