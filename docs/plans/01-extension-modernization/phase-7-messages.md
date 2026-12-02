---
type: Plan
title: "Phase 7 — Messages and HTML sanitization"
description: Port chat to typed components and render remote HTML through a sanitizer instead of raw v-html.
tags: [plan, phase, vue, messaging, security]
timestamp: 2026-12-02T18:47:40+01:00
id: 7
depends_on: [3, 5]
touches: [src/components/Messages.vue, src/lib/messages.ts]
---

[← Overview](overview.md)

**Status:** ✅ done

## Goal

Chat keeps its formatting and links, but remote HTML can no longer execute script or event handlers. Scrolling and optimistic sends survive the port.

## Changes

- Rewrite `Messages.vue` in `<script setup lang="ts">` with a typed `Message` list from the store. Keep the TipTap input; on send, generate the id with `@/lib/id`, append optimistically, call the session service, and clear the editor only after the send resolves. Surface a send failure instead of dropping it.
- `src/lib/messages.ts`:
  - `sortMessages()` returns a sorted copy (never mutates `store.messages`).
  - `sanitizeMessageHtml()` uses DOMPurify with an allowlist for the formatting TipTap can produce (`p`, `br`, `strong`, `em`, `u`, `s`, `ul`, `ol`, `li`, `a`, `code`, `pre`, `blockquote`) and only `href`/`title`/`target`/`rel` attributes. Force `target="_blank"` + `rel="noopener noreferrer"` on links.
  - `linkifyText()` walks text nodes in the sanitized fragment and wraps bare `http(s)` URLs, so URLs are linkified without re-parsing untrusted HTML as markup.
  - `formatMessageDate()` is the only place `toLocaleDateString` is called.
- Use a `ref` for the message scroll container; `nextTick` scroll-to-bottom on update. Remove the global `document.querySelector('.col-ex-message-container')`.
- Keep the author color lookup by display name (the data model has no author id); document it as a known limitation rather than changing the schema in this phase.
- `dompurify` is already in phase 1's dependency set; remove the unused `addMessageToSession` import.

## Data structures

```ts
interface Message { id: string; user: string; text: string; date: number }
```

`text` stays HTML on the wire (TipTap output); it is sanitized at render time, not at write time, so old messages are covered too.

## Verification

- Send formatted text (bold, list, link) and verify it renders after a reload and in a second browser.
- Inject fixtures `<img src=x onerror="alert(1)">`, `<script>alert(1)</script>`, and a `javascript:` link: no dialog, no script, no executable href.
- A message containing a bare URL renders a clickable link with `rel="noopener noreferrer"`.
- Open the session with 100 messages: the list is sorted ascending, scrolls to the bottom, and sending does not mutate the store array in place.
- Failure check: bypass `sanitizeMessageHtml` for one fixture and confirm the XSS test fails.

## Demo

The chat renders remote HTML safely and keeps formatting; the DOM contains no inline event handlers from messages.
