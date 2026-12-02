---
type: Plan
title: Collaboration UX redesign
description: Replace the one-long-sidebar model with a presence HUD, a guided session sheet, tabbed panel, annotation toolbar and clearer collaboration states.
tags: [plan, ux, design, collaboration]
timestamp: 2026-12-02T22:30:00+01:00
---

> Living, transient design plan. Status is self-documented per phase; update it as each lands.

# Collaboration UX redesign

## Scope

**P0**

- Guided create/join/profile sheet instead of `prompt()`/`alert()` chains.
- Invite link + code with copy feedback; no raw session/user IDs in the main UI.
- Presence HUD and a **People / Notes / Chat** tabbed panel.
- Session admin moved to the panel header; current user name always visible.

**P1**

- Annotation toolbar (select, marker, note, undo, shapes toggle) instead of a sidebar button.
- Translucent author-colored annotations; notes carry a readable text surface.
- Off-screen participant indicators and a clear “Following … · Stop” banner.
- Chat system events, unread badge, real composer/empty state.

**P2 / phase 11**

- Loading, connecting, offline and empty states everywhere.

Out of scope: authentication, per-tab identity, native side panel migration, backend changes.

## Phases

1. **Session sheet + connection state** — sheet component, invite links, no prompts, connecting/error states.
2. **Panel shell + tabs** — header/HUD, People/Notes/Chat, unread badge, empty states, notes list.
3. **Annotation toolbar** — bottom tool palette, translucent annotations, undo, editor surface.
4. **Presence layer** — off-screen indicators, follow banner, participant affordances.
5. **Chat context** — system events, unread behavior, composer polish.
6. **Verification** — typecheck, Playwright, screenshots of idle/connecting/connected/notes/chat.

## Constraints

- Keep the existing background service, Firestore contract and coordinate model.
- Keep the shadow DOM and design tokens from the current pass.
- No new backend or auth work.
- All in-page UI stays inside the shadow root; no new global CSS.

## Status

- ✅ Guided session sheet, invite links and connection/error states.
- ✅ Presence HUD with People / Notes / Chat tabs, counts and unread badge.
- ✅ Annotation toolbar with select, draw, note, undo and visibility controls.
- ✅ Translucent annotations with readable note surfaces and a notes list.
- ✅ Off-screen participant pills and follow banner.
- ✅ Chat activity lines, time stamps and composer polish.
- ✅ Loading, offline and empty states.

## Verification

- `pnpm check-types` clean.
- `pnpm test:e2e` 11/11, including the guided-sheet and narrow-panel regressions.
- Both targets build; live two-profile session used for the screenshots.
- Screenshots: `/home/jo/Pictures/collab-extension-ux/final-ux-people.png`, `final-ux-notes.png`, `final-ux-chat.png`, `final-ux-popup.png`.
