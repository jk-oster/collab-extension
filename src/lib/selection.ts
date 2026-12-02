import type { RemoteUser } from "@/types";

/** Class on every span the highlighter inserts into the host page. */
export const HIGHLIGHT_CLASS = "col-ex-selected-text";

const FALLBACK_HIGHLIGHT_COLOR = "#ffff00";
const MIN_SELECTION_LENGTH = 3;
const HEX_COLOR_PATTERN = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** The extension's own UI, form controls and executable/raw containers are never wrapped. */
const SKIPPED_ANCESTOR_SELECTOR = [
  "collab-extension-ui",
  "script",
  "style",
  "noscript",
  "template",
  "textarea",
  "input",
  "select",
  "option",
  `.${HIGHLIGHT_CLASS}`,
].join(",");

/** Spans inserted by this module, so cleanup only removes our own nodes. */
const insertedHighlights = new Set<HTMLSpanElement>();

/** Current page text selection; empty when nothing is selected. */
export function getSelectionText(): string {
  return window.getSelection()?.toString() ?? "";
}

/** Accept only `#rgb`/`#rrggbb`; anything else falls back to yellow. */
export function normalizeHighlightColor(color: string): string {
  const candidate = color.trim();
  return HEX_COLOR_PATTERN.test(candidate) ? candidate : FALLBACK_HIGHLIGHT_COLOR;
}

/** Wrap every occurrence of `text` in page text; returns the number of ranges. */
export function highlightTextOccurrences(text: string, color: string): number {
  if (text.length < MIN_SELECTION_LENGTH || document.body === null) return 0;

  const backgroundColor = normalizeHighlightColor(color);
  let highlightCount = 0;

  for (const node of collectHighlightableTextNodes()) {
    highlightCount += highlightTextNode(node, text, backgroundColor);
  }

  return highlightCount;
}

/** Replace all highlights with the selections of the given users. */
export function highlightUsersSelections(users: readonly RemoteUser[]): number {
  clearSelectionHighlights();

  let highlightCount = 0;
  for (const user of users) {
    if (!user.selectedText) continue;
    highlightCount += highlightTextOccurrences(user.selectedText, user.color);
  }

  return highlightCount;
}

/** Unwrap every span this module inserted; page text content stays identical. */
export function clearSelectionHighlights(): void {
  for (const span of insertedHighlights) {
    const parent = span.parentNode;
    if (!parent) continue;

    span.replaceWith(...Array.from(span.childNodes));
  }

  insertedHighlights.clear();
}

/** Snapshot of text nodes so wrapping one node cannot disturb the walk. */
function collectHighlightableTextNodes(): Text[] {
  if (document.body === null) return [];

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode(node: Node): number {
      const parent = node.parentElement;
      if (parent === null || parent.isContentEditable) return NodeFilter.FILTER_REJECT;
      if (parent.closest(SKIPPED_ANCESTOR_SELECTOR) !== null) return NodeFilter.FILTER_REJECT;

      return NodeFilter.FILTER_ACCEPT;
    },
  });

  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current !== null) {
    if (current.nodeType === Node.TEXT_NODE) textNodes.push(current as Text);
    current = walker.nextNode();
  }

  return textNodes;
}

/** Wrap occurrences end-first; `surroundContents` splits the node so earlier indices stay valid. */
function highlightTextNode(node: Text, text: string, backgroundColor: string): number {
  let count = 0;
  let index = node.data.lastIndexOf(text);

  while (index !== -1) {
    const span = document.createElement("span");
    span.className = HIGHLIGHT_CLASS;
    span.style.backgroundColor = backgroundColor;

    const range = document.createRange();
    range.setStart(node, index);
    range.setEnd(node, index + text.length);

    if (node.parentNode === null) break;

    range.surroundContents(span);
    insertedHighlights.add(span);
    count += 1;

    index = node.data.lastIndexOf(text);
  }

  return count;
}
