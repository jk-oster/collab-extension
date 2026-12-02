---
type: Plan
title: "Phase 4 — Shadow-DOM mount and CSS isolation"
description: Mount the in-page UI in an open shadow root with inlined SCSS, removing all global styles and host-page collisions.
tags: [plan, phase, shadow-dom, css, content-script]
timestamp: 2026-12-02T18:47:40+01:00
id: 4
depends_on: [1]
touches: [src/content-scripts/main.js, src/content-scripts/main.ts, src/style/content.scss, src/components/App.vue, src/components/Messages.vue, src/components/Shapes.vue, src/components/Draggable.vue, src/components/UserCursor.vue]
---

[← Overview](overview.md)

**Status:** ✅ done

## Goal

The sidebar, cursors, shapes, and messages render identically on hostile pages, and no extension CSS reaches the host document. Geometry stays correct while scrolling.

## Changes

- `src/content-scripts/main.ts` (delete `.js`): import `contentCss from "@/style/content.scss?inline"`; call `createIsolatedElement({ name: "collab-extension-ui", mode: "open", css: { textContent: contentCss }, isolateEvents: ["keydown", "keyup", "keypress"] })`; append `parentElement` to `document.body`; mount `App` into `isolatedElement`; keep `window.collabExtension` for debugging with a typed global declaration.
- `src/style/content.scss`: collect every unscoped rule from `App.vue`, `Messages.vue`, `Shapes.vue`, `Draggable.vue`, and `UserCursor.vue`. Remove those `<style>` blocks. Keep the `.col-ex-` prefix and the existing hand-written utility classes, but rename the generic ones (`.translate-x-0`, `.duration-300`, `.ease-in-out`) to `col-ex-` variants because they no longer need to match anything.
- Add `:host { position: absolute; top: 0; left: 0; width: 100%; height: 0; z-index: 2147483647; pointer-events: none; overflow: visible; }`. Interactive surfaces get `pointer-events: auto`; cursor badges stay click-through. The host sits at the document origin so page-coordinate shapes keep working; the sidebar keeps `position: fixed` relative to the viewport.
- Delete `html { scroll-behavior: smooth }` and the unscoped `.popup-container`/`.popup-button` selectors from the content bundle. Smooth follow-scrolling moves to explicit `scrollTo({ behavior: "smooth" })` in phase 8.
- The selection highlight keeps inline colors and no longer depends on a global `.col-ex-selected-text` rule. Page text outside the shadow root stays the only host-DOM mutation.
- Popup styles are untouched; only the content-script bundle changes.

## Data structures

No new data. The layout contract is the new one:

```text
custom element (absolute, document origin, pointer-events: none)
└─ shadow root (all styles inlined)
   ├─ fixed sidebar / toggle button (pointer-events: auto)
   ├─ absolute cursors and shapes (page coordinates)
   └─ draw shield (pointer-events: auto only while drawing)
```

## Verification

- `dist/*/manifest.json` has no `content_scripts[].css` entry and no extension `<style>`/`<link>` is added to `document.head`.
- Load the built extension on a page that resets `* { all: unset }` and on a Tailwind-heavy page: sidebar/button styling is unchanged, host layout is unchanged, and the page's own `.duration-300` behaves as before.
- Scroll to a tall section: shapes and remote cursors stay aligned with the page; the sidebar stays fixed.
- Clicking through a cursor badge hits the page element underneath; dragging a shape still works.
- Failure check: temporarily remove the `?inline` marker; the manifest should gain a `css` entry and the test must fail, proving isolation is actually asserted.

## Demo

The page's DevTools show a single custom element with an open shadow root; no extension rules appear in the document stylesheet.
