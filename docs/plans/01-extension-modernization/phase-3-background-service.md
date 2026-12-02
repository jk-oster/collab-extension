---
type: Plan
title: "Phase 3 — Background session service and typed messaging"
description: Move all Firestore access into one background service exposed by proxy-service, and push snapshots to subscribed tabs over typed messaging.
tags: [plan, phase, background, firebase, messaging]
timestamp: 2026-12-02T18:47:40+01:00
id: 3
depends_on: [2]
touches: [src/background.js, src/background.ts, src/firebase.js, src/background-services/, src/messaging.ts, src/session.ts, src/service.js, src/components/Shapes.vue, src/components/Messages.vue, src/components/Editor.vue]
---

[← Overview](overview.md)

**Status:** ✅ done

## Goal

Content scripts, popup, and background no longer each initialize Firebase. One `SessionService` owns writes and `onSnapshot` listeners; callers use an async proxy, and realtime updates arrive as typed messages.

## Changes

- `src/background-services/session-service.ts`:
  - Firestore client (`initializeApp`/`getFirestore`) and all document helpers live here. Firebase 13's modular API is unchanged for these imports; keep the default MV3 CSP. Same paths and field names: `sessions/{id}/users|shapes|messages`.
  - Commands: `createSession(user)`, `joinSession(sessionId, user)`, `leaveSession(userId)`, `updatePosition(position)`, `saveShape(shape)`, `deleteShape(shapeId)`, `addMessage(message)`, `deleteMessage(messageId)`.
  - Owns the active session id, the three `onSnapshot` unsubscribers, and a `Set<number>` of subscribed tab ids. `createSession` also writes `sessions/{id}` metadata (`{ id, createdAt }`) so a session document actually exists; `joinSession` stays permissive and writes the user document even if metadata is missing.
  - `leaveSession` deletes the caller's user document and stops watchers when the last tab unsubscribes. `browser.tabs.onRemoved` removes stale tab ids; no watcher survives an empty subscriber set.
  - MV3 evicts idle service workers, killing `onSnapshot` listeners. Persist `{ sessionId, tabIds }` in `browser.storage.local` and call `ensureActiveSession()` at the start of every command and on `session:subscribe`; it rehydrates the Firebase app and watchers when the worker wakes. Updates emitted while the worker is asleep are still lost until the next command — document that gap instead of pretending it is solved.
  - Broadcasts snapshots to every subscribed tab through `sendMessage('session:users' | 'session:shapes' | 'session:messages', data, tabId)`.
  - `@webext-core/proxy-service` 3.x removed `defineProxyService`. Export a typed key and use `registerService(key, new SessionService())` in the background and `createProxyService<SessionServiceApi>(key)` everywhere else.
- `src/messaging.ts`: `defineExtensionMessaging` (4.x keeps the same API) protocol for `session:subscribe`, `session:unsubscribe`, and the three push events, with `RemoteUser`/`Shape`/`Message` payload types.
- `src/background.ts` (delete `background.js`): run the storage migration on install, register the service at the top before importing feature modules, wire `session:subscribe`/`unsubscribe` to the service, and keep the service-worker module free of content-only code.
- `src/session.ts` (content facade): subscribe → join/create → map pushed snapshots into the store; expose the command functions the current UI already calls. `src/service.js` keeps exporting `createSession`, `joinSession`, `deleteCurrentSession`, `startSession` from this facade so components do not change yet.
- Replace `getRandId` imports from `firebase.js` in `Shapes.vue`, `Messages.vue`, and `Editor.vue` with `@/lib/id`. Delete `src/firebase.js`.
- Keep clipboard/prompt/selection/follow helpers in `service.js` for phase 8.

## Data structures

```ts
interface SessionSnapshot { users: RemoteUser[]; shapes: Shape[]; messages: Message[] }
type SessionEvents = {
  'session:subscribe': (sessionId: string) => void;
  'session:unsubscribe': () => void;
  'session:users': (users: RemoteUser[]) => void;
  'session:shapes': (shapes: Shape[]) => void;
  'session:messages': (messages: Message[]) => void;
};
interface SessionServiceApi { createSession(user: RemoteUser): Promise<string>; /* … */ }
export const SESSION_SERVICE = 'session' as ProxyServiceKey<SessionServiceApi>;
```

Document ids are injected into returned snapshots (`{ ...doc.data(), id: doc.id }`) so consumers stop depending on a duplicated `id` field.

## Verification

- `pnpm check-types` + `pnpm build` green; `dist/*/src/content-scripts/main.js` contains no Firebase SDK and no second app initialization.
- Two profiles: create in A, join in B; cursor moves, a shape, and a message appear in A. In Firestore, `sessions/{id}` and the user/shape/message documents exist with the expected fields.
- Leave in B: B's user document disappears and A stops receiving B's cursor. Close B's tab without leaving: `tabs.onRemoved` removes the subscription.
- Failure check: call a service method from a context where the service is not registered; it must reject, and the UI must surface it instead of silently continuing.

## Demo

The Network panel shows Firestore traffic only from the service worker; content scripts are pure UI plus messaging.
