import { denormalizePoint } from "@/lib/coordinates";
import type { RemoteUser } from "@/types";

/** Scroll so the target's normalized position sits in the vertical middle of the viewport. */
export function scrollToUser(user: RemoteUser, behavior: ScrollBehavior = "smooth"): void {
  const point = denormalizePoint({ x: user.mouseX, y: user.mouseY });

  window.scrollTo({
    top: point.y - window.innerHeight / 2,
    behavior,
  });
}

/** The followed user, or `null` when nobody is followed or the user left the session. */
export function findFollowTarget(
  users: readonly RemoteUser[],
  userId: string,
): RemoteUser | null {
  if (!userId) return null;

  return users.find((user) => user.id === userId) ?? null;
}
