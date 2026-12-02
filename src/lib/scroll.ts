import { denormalizePoint, getWindowTotalHeight } from "@/lib/coordinates";
import type { RemoteUser } from "@/types";

/** Scroll to the target's normalized scroll position; fall back to their cursor for old documents. */
export function scrollToUser(user: RemoteUser, behavior: ScrollBehavior = "smooth"): void {
  if (typeof user.scrollY === "number") {
    window.scrollTo({ top: scrollTopForRatio(user.scrollY), behavior });
    return;
  }

  const point = denormalizePoint({ x: user.mouseX, y: user.mouseY });
  window.scrollTo({
    top: point.y - window.innerHeight / 2,
    behavior,
  });
}

/** Maximum scroll offset on the current page, never negative. */
export function getMaxScrollTop(): number {
  return Math.max(0, getWindowTotalHeight() - window.innerHeight);
}

export function scrollTopForRatio(ratio: number): number {
  return Math.min(Math.max(ratio, 0), 1) * getMaxScrollTop();
}

/** The followed user, or `null` when nobody is followed or the user left the session. */
export function findFollowTarget(
  users: readonly RemoteUser[],
  userId: string,
): RemoteUser | null {
  if (!userId) return null;

  return users.find((user) => user.id === userId) ?? null;
}
