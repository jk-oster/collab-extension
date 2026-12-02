---
type: Plan
title: "Phase 5 — Shell and primitive components"
description: Port the app shell, popup, icon renderer, editor and small UI primitives to typed script-setup components.
tags: [plan, phase, vue, typescript, components, tiptap]
timestamp: 2026-12-02T18:47:40+01:00
id: 5
depends_on: [2, 3, 4]
touches: [src/components/App.vue, src/components/Draggable.vue, src/components/Icon.vue, src/components/UserCursor.vue, src/components/UserScrollFollow.vue, src/components/Editor.vue, src/components/Popup.vue, src/popup/popup.html, src/popup/popup.css, src/lib/users.ts, src/lib/tabs.ts, src/messaging.ts, package.json, pnpm-lock.yaml]
---

[← Overview](overview.md)

**Status:** ✅ done

## Goal

Every remaining component is on the Composition API, the shared shell and primitives are typed and idiomatic, the popup edits the real store, and the TipTap wrapper is on v3. Shapes and messages still use the same primitives.

## Changes

- **All components** move to `<script setup lang="ts">` with `defineProps`/`defineEmits`; no `this`, no Options API `export default {}`, no untyped event bus. This phase converts `App`, `Draggable`, `Icon`, `UserCursor`, `UserScrollFollow`, `Editor`, and `Popup`; phases 6–7 convert `Shapes` and `Messages`, so no Options API component survives the plan. Pure helpers (filtering users, badge styles, initial letters) go to `src/lib/users.ts`.
- **`Icon.vue`**: replace `vue-icomoon` — unmaintained since 2023 and its package `exports` hides the declarations from modern `moduleResolution`. Render from `src/assets/selection.json` directly: typed `IconSet` (icons with `properties.name` and `icon.paths`), a computed path list, `<svg :width="size" :height="size" viewBox="0 0 1024 1024">` with `fill="currentColor"`. Same public API (`name`, `size`, `color`, `title`). Remove the `vue-icomoon` dependency.
- **`Editor.vue`**: TipTap 3.35. Use `useEditor` (or a `shallowRef<Editor | null>` with `markRaw`) so the instance is not made reactive. `commands.setContent(value, { emitUpdate: false })` — the v2 `false` second argument now means `emitUpdate: true` and causes a feedback loop. Configure StarterKit for v2 parity: `StarterKit.configure({ link: false, underline: false, trailingNode: false, listKeymap: false })`. Keep the `modelValue` watch, `update:modelValue` emit, generated `editorId`, and destroy on unmount. Do not hard-code `class="test"`.
- **`Popup.vue`**: consume the shared store after `initializeStore()`; drop the detached `data.store` and the 300 ms `restart-interval` timeout. Selects write the store (the watcher persists); actions call the session facade or a typed `sendToActiveTab` helper in `src/lib/tabs.ts`. Move the inline `<style>` from `popup.html` into `src/popup/popup.css` linked from the HTML.
- **`App.vue`**: remove dead `saveMenuPosition`; fix the user link (`:href`, not `{{ }}` in an attribute); expose `usersToDisplay` as a typed computed; keep the existing sidebar structure.
- **`Draggable.vue`**: fix the prop/data name collisions (`type`, `dragShield`), type the props, clean up window listeners on unmount, and keep the emitted `dragging` payload.
- **`UserCursor.vue` / `UserScrollFollow.vue`**: typed `RemoteUser[]` props, typed computed styles, no global `document.querySelector`.

## Data structures

```ts
interface RemoteUser { id: string; name: string; url: string; mouseX: number; mouseY: number; selectedText: string; color: string }
interface IconSet { height: number; icons: Array<{ properties: { name: string }; icon: { paths: string[] } }> }
```

## Verification

- `pnpm check-types` and both builds green; Vue logs no "Failed to resolve component".
- `rg -n "export default \\{|defineComponent\\(" src/components` returns no component definitions for the files converted in this phase; after phases 6–7 the whole directory is clean.
- Popup: every control writes immediately, survives a reload, and the sidebar reacts without reopening the popup.
- Sidebar: toggle, drag, user list, "open user's page", invite hint, and cursor badges render; `showSelf` still hides the own cursor.
- Editor: typing updates the model, external model changes do not loop, and formatting survives a save/reload.
- Failure check: remove the StarterKit `link: false` override and verify the parity test/document schema changes; this proves the v2-behavior guard is real.

## Demo

All primitives are typed and the popup shares one source of truth with the page UI.
