import type { CSSProperties } from "vue";
import { denormalizePoint } from "@/lib/coordinates";
import { isSameUrl } from "@/lib/url";
import type { RemoteUser } from "@/types";

/** Users the sidebar and cursor layer should draw for this profile. */
export function filterUsersForDisplay(
  users: RemoteUser[],
  userId: string,
  showSelf: boolean,
): RemoteUser[] {
  return showSelf ? users : users.filter((user) => user.id !== userId);
}

/** Cursors are scoped to the page the user is currently on. */
export function isUserOnCurrentPage(user: RemoteUser, currentUrl = window.location.href): boolean {
  return isSameUrl(user.url, currentUrl);
}

/** Absolute cursor position; stored coordinates are normalized against the full document. */
export function getCursorStyle(user: RemoteUser): CSSProperties {
  const point = denormalizePoint({ x: user.mouseX, y: user.mouseY });

  return {
    top: `${Math.round(point.y)}px`,
    left: `${Math.round(point.x)}px`,
  };
}

/** Flip the name badge left when the cursor is close to the right edge. */
export function isCursorNearRight(user: RemoteUser, margin = 160): boolean {
  const point = denormalizePoint({ x: user.mouseX, y: user.mouseY });
  return point.x > window.innerWidth - margin;
}

/** Flip the name badge up when the cursor is close to the bottom edge. */
export function isCursorNearBottom(user: RemoteUser, margin = 48): boolean {
  const point = denormalizePoint({ x: user.mouseX, y: user.mouseY });
  return point.y - window.scrollY > window.innerHeight - margin;
}

/** One or two uppercase letters for the avatar badge. */
export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";

  return words
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

/** Fallback label so an empty name never renders as a blank badge. */
export function getDisplayName(name: string): string {
  return name.trim() || "Anonymous";
}
