---
type: Plan
title: "Phase 8 — Session, selection and follow lifecycle"
description: Finish the content-side runtime: session join/leave, position sync, selection highlighting, follow scrolling and listener cleanup.
tags: [plan, phase, session, selection, lifecycle]
timestamp: 2026-12-02T18:47:40+01:00
id: 8
depends_on: [3, 5, 6, 7]
touches: [src/components/App.vue, src/components/UserScrollFollow.vue, src/components/Popup.vue, src/session.ts, src/lib/selection.ts, src/lib/session-actions.ts, src/composables/, src/background.ts, src/background-services/session-service.ts, src/service.js]
---

[← Overview](overview.md)

**Status:** ✅ done

## Goal

The runtime behaves predictably: leave actually leaves, one interval drives position updates, listeners are removed, selection highlighting no longer destroys host DOM, and follow-scrolling still feels smooth without a global CSS rule.

## Changes

- **Session facade (`src/session.ts`)**:
  - `initSession()` waits for `storeInitialized`, subscribes to the background, then auto-rejoins when `sessionId`/`userId`/`name` exist.
  - `createSession()` persists the id returned by the service, copies it, prompts for a name, and joins. `joinSession()` keeps the prompt flow but rejects an empty/cancelled id instead of persisting `null`.
  - `leaveSession()` calls the service (delete own user document, stop watchers when the last tab leaves), unsubscribes, clears `sessionId`/session-scoped data, and stops timers. The UI label becomes "Leave Session"; there is no session-wide delete in the client SDK.
  - Position sync uses `store.updateInterval` (clamped to a 100 ms minimum) instead of the hard-coded 500 ms, sends only on change, and clears `selectedText` when the selection becomes empty.
  - Split prompts/clipboard into `src/lib/session-actions.ts`; keep the existing `alert`/`prompt` UX for now.
  - Delete `src/service.js`; its remaining helpers move to `src/lib/` and `src/composables/`.
- **Selection (`src/lib/selection.ts` + `useSelectionSync`)**:
  - Replace the `innerHTML`/`outerHTML` rewrite with a `TreeWalker` over page text nodes and `Range.surroundContents` (splitting text nodes when needed). Never touch the extension's shadow host, `<script>`, `<style>`, `<textarea>`, or form values.
  - Validate `user.color` as `#rgb`/`#rrggbb`; set the highlight style through the DOM, not an HTML string.
  - `mouseup` on an empty selection clears `store.selectedText`; `popstate`/`hashchange` refresh `store.url` so SPA navigation updates the page scope without waiting for a mouse move.
  - Cleanup removes every highlight on leave/unmount.
- **Follow (`useFollow`)**:
  - Keep the 300 ms poll, stop when the target leaves the session or changes URL, and use `window.scrollTo({ top, behavior: "smooth" })` (the global `scroll-behavior` rule was removed in phase 4).
  - Stop the interval when `userToFollow` is empty; clear it on unmount.
- **`App.vue`**: `onMounted` runs `initializeStore()` + `initSession()`; `onBeforeUnmount` calls every cleanup. Remove the remaining dead code and legacy dispatch helpers.
- **Background**: `ensureActiveSession()` rehydrates watchers from `storage.local`; `tabs.onRemoved` and `session:unsubscribe` clean subscriptions; `leaveSession` deletes the user document. A second tab may still overwrite the same profile user document — document it, do not redesign the identity model here.

## Data structures

```ts
interface SessionState { sessionId: string | null; subscribedTabs: number[] }
```

`truncate`/normalization helpers stay pure; the composables own timers and listeners. One cleanup function per composable, called from `App.vue`.

## Verification

- Two profiles: create/join, move, follow, jump, draw, chat, select text, leave. Leaving removes the user document and the remote cursor within one snapshot; the follower stops.
- Set the interval to 2000 ms: network writes drop accordingly; set it to 100 ms: they increase but are clamped.
- Select text on a page with an `<input>` and a framework-driven list: input values and page listeners survive; highlights disappear on leave.
- SPA navigation (`history.pushState` + `popstate`) updates the URL scope without a mouse move.
- Extension reload: only one interval and one set of listeners run; no duplicate messages/cursors.
- Close the tab without leaving: the background drops the subscription on `tabs.onRemoved`.
- Failure check: temporarily restore the `innerHTML` highlighter and verify the input/listener test fails.

## Demo

Leaving a session actually cleans up, and selection highlighting is non-destructive on real pages.
