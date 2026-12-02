import DOMPurify from "dompurify";
import type { Message } from "@/types";

/** Formatting StarterKit can emit; anything else in remote HTML is dropped. */
const ALLOWED_TAGS = [
  "p",
  "br",
  "strong",
  "em",
  "u",
  "s",
  "ul",
  "ol",
  "li",
  "a",
  "code",
  "pre",
  "blockquote",
];

/** `target`/`rel` are allowed because we overwrite them below, never because we trust them. */
const ALLOWED_ATTRIBUTES = ["href", "title", "target", "rel"];

/** Class the stylesheet uses for chat links; set by us, never copied from input. */
const LINK_CLASS = "col-ex-link";

/** Bare URLs are only recognised outside existing links. */
const BARE_URL_PATTERN = /https?:\/\/[^\s<>"']+/gi;

/** Characters the pattern swallows at the end of a sentence rather than from the URL. */
const TRAILING_PUNCTUATION = new Set([".", ",", ";", ":", "!", "?", "'", '"', "\u2019", "\u201d"]);

/** Closing bracket -> its opening partner, for balance-aware trimming. */
const CLOSING_BRACKETS: Record<string, string> = { ")": "(", "]": "[", "}": "{" };

/** Ascending by timestamp; a copy, so the reactive store array is never reordered. */
export function sortMessages(messages: readonly Message[]): Message[] {
  return [...messages].sort((left, right) => left.date - right.date);
}

/** Allowlist-sanitize TipTap HTML for `v-html`; old messages pass through it too. */
export function sanitizeMessageHtml(html: string): string {
  return serializeFragment(createSanitizedFragment(html));
}

/** Wrap bare `http(s)` URLs in text nodes of the sanitized fragment, never in markup. */
export function linkifyText(html: string): string {
  const fragment = createSanitizedFragment(html);

  for (const textNode of collectLinkableTextNodes(fragment)) {
    wrapBareUrls(textNode);
  }

  return serializeFragment(fragment);
}

/** The only place message timestamps are formatted for display. */
export function formatMessageDate(date: number): string {
  const parsed = new Date(date);

  return Number.isNaN(parsed.getTime())
    ? ""
    : parsed.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
}

/**
 * Single sanitizing parse for both public helpers. DOMPurify builds the
 * fragment, so untrusted input never reaches a raw `innerHTML` assignment.
 */
function createSanitizedFragment(html: string): DocumentFragment {
  const fragment = DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR: ALLOWED_ATTRIBUTES,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  });

  if (!fragment) return document.createDocumentFragment();

  for (const anchor of fragment.querySelectorAll("a")) {
    anchor.setAttribute("target", "_blank");
    anchor.setAttribute("rel", "noopener noreferrer");
    anchor.classList.add(LINK_CLASS);
  }

  return fragment;
}

/** Serialize a fragment we built or DOMPurify returned, never a remote string. */
function serializeFragment(fragment: DocumentFragment): string {
  const container = document.createElement("div");
  container.append(fragment);

  return container.innerHTML;
}

/** Text nodes outside anchors, collected first so splitting does not disturb the walker. */
function collectLinkableTextNodes(fragment: DocumentFragment): Text[] {
  const textNodes: Text[] = [];
  const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_TEXT);

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node instanceof Text && !node.parentElement?.closest("a")) {
      textNodes.push(node);
    }
  }

  return textNodes;
}

/** Replace one text node with plain text plus anchors for every bare URL it contains. */
function wrapBareUrls(textNode: Text): void {
  const text = textNode.data;
  const ownerDocument = textNode.ownerDocument;
  if (!ownerDocument) return;

  const fragment = ownerDocument.createDocumentFragment();
  let consumedUpTo = 0;

  for (const match of text.matchAll(BARE_URL_PATTERN)) {
    const url = trimTrailingPunctuation(match[0]);
    const start = match.index ?? 0;

    if (url.length === 0) continue;

    if (start > consumedUpTo) {
      fragment.append(text.slice(consumedUpTo, start));
    }

    fragment.append(createLink(ownerDocument, url));
    consumedUpTo = start + url.length;
  }

  if (consumedUpTo === 0) return;

  if (consumedUpTo < text.length) {
    fragment.append(text.slice(consumedUpTo));
  }

  textNode.replaceWith(fragment);
}

/** Anchor with a literal text label; the URL is an attribute value, not markup. */
function createLink(ownerDocument: Document, url: string): HTMLAnchorElement {
  const anchor = ownerDocument.createElement("a");

  anchor.className = LINK_CLASS;
  anchor.setAttribute("href", url);
  anchor.setAttribute("target", "_blank");
  anchor.setAttribute("rel", "noopener noreferrer");
  anchor.textContent = url;

  return anchor;
}

/** Drop sentence punctuation and unbalanced closing brackets swallowed by the pattern. */
function trimTrailingPunctuation(url: string): string {
  let trimmed = url;

  while (trimmed.length > 0) {
    const last = trimmed.charAt(trimmed.length - 1);

    if (TRAILING_PUNCTUATION.has(last)) {
      trimmed = trimmed.slice(0, -1);
      continue;
    }

    const opening = CLOSING_BRACKETS[last];
    if (!opening || countOccurrences(trimmed, opening) >= countOccurrences(trimmed, last)) break;

    trimmed = trimmed.slice(0, -1);
  }

  return trimmed;
}

function countOccurrences(value: string, character: string): number {
  return value.split(character).length - 1;
}
