---
type: Plan
title: "Phase 6 — Shapes and Tiptap editor"
description: Port the shape drawing, dragging, resizing and text editing to typed components inside the shadow overlay, with clean listener lifecycle.
tags: [plan, phase, vue, shapes, tiptap]
timestamp: 2026-12-02T18:47:40+01:00
id: 6
depends_on: [3, 5]
touches: [src/components/Shapes.vue, src/lib/shapes.ts, src/types.ts]
---

[← Overview](overview.md)

**Status:** ⬜ open

## Goal

Shape behavior is preserved on the new service and shadow overlay, the body-level listener leaks are gone, and shapes no longer write to `storage.sync`.

## Changes

- Extract the geometry into `src/lib/shapes.ts` as pure functions: normalize a page point, denormalize for render, compute a shape from two points, apply drag/resize deltas, clamp minimum/negative sizes, and filter shapes for the current URL. The component keeps only reactive state and DOM events.
- Rewrite `Shapes.vue` in `<script setup lang="ts">` with a typed `Shape` prop/model. **Remove `<Teleport to="body">`**: teleported nodes escape the shadow root and lose all styles. Render shapes in place inside the overlay; the host is anchored at the document origin, so absolute page coordinates still work.
- Replace the permanent `body` mousedown/mousemove/mouseup listeners with document listeners added only for the duration of a draw, and removed on mouseup/unmount. Use `pointerdown`/`pointermove`/`pointerup` so pen/touch do not need separate code.
- Drag and resize use `clientX/clientY` deltas against the shape's rendered rect, then re-normalize on release. The existing three handles (right, bottom, both) stay.
- Delete-by-keyboard moves to `@keydown.delete` on the focused shape; remove the per-click `addEventListener('keydown')` leak. Delete only the Firestore document — never write `store.shapes` or a `shapes` key to `storage.sync` (today's accidental write).
- Keep `showShapes` persisted via the store; keep the existing toolbar and per-shape info bar. Shape text still uses `Editor.vue`; the shape document is written once on blur/Alt+Enter, not on every keystroke.

## Data structures

```ts
interface Shape {
  id: string; user: string; url: string;
  left: number; top: number; width: number; height: number; // normalized 0..1
  color: string; date: number; text?: string;
}
```

`left/top` are document-relative ratios; width/height are ratios of viewport width / document height. Negative drag results are normalized to a positive rect before saving.

## Verification

- Draw at the top, scroll 2,000 px, draw again: both shapes stay on their page coordinates; cursors remain aligned.
- Drag, resize from all three handles, edit text, press Delete, reload: the document is gone from Firestore and does not reappear.
- `browser.storage.sync` contains no `shapes` key after deleting a shape.
- Unmount/leave the session: no `pointermove` handler remains (check with a listener counter or DevTools) and drawing does not continue after the sidebar is gone.
- Failure check: re-enable the old permanent body listeners and verify the leak test fails.

## Demo

A second browser sees shapes appear and disappear live; the first browser's page DOM contains only the shadow host.
