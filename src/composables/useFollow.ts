import { watch, type WatchStopHandle } from "vue";
import { scrollTopForRatio, findFollowTarget, scrollToUser } from "@/lib/scroll";
import { isSameUrl } from "@/lib/url";
import { store } from "@/store";

export const FOLLOW_POLL_INTERVAL_MS = 300;

export interface FollowLifecycle {
  start: () => void;
  stop: () => void;
}

export function useFollow(): FollowLifecycle {
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let stopFollowWatch: WatchStopHandle | null = null;
  let stopPausedWatch: WatchStopHandle | null = null;
  let applyingScroll = false;
  let applyingTimer: ReturnType<typeof setTimeout> | null = null;
  let lastAppliedTop: number | null = null;
  let started = false;

  function stopPolling(): void {
    if (pollTimer === null) return;

    clearInterval(pollTimer);
    pollTimer = null;
  }

  function startPolling(): void {
    if (pollTimer !== null) return;

    pollTimer = setInterval(syncScrollToUser, FOLLOW_POLL_INTERVAL_MS);
  }

  function finishApplyingScroll(): void {
    applyingScroll = false;
    applyingTimer = null;
  }

  function applyScroll(top: number): void {
    applyingScroll = true;
    lastAppliedTop = top;

    if (applyingTimer !== null) clearTimeout(applyingTimer);
    applyingTimer = setTimeout(finishApplyingScroll, 700);

    window.scrollTo({ top, behavior: "smooth" });
  }

  function syncScrollToUser(): void {
    if (!store.userToFollow) {
      stopPolling();
      return;
    }

    if (store.followPaused) return;

    const target = findFollowTarget(store.users, store.userToFollow);

    if (target === null || !isSameUrl(target.url)) {
      store.userToFollow = "";
      stopPolling();
      return;
    }

    if (typeof target.scrollY !== "number") {
      // Compatibility with user documents written before scroll sync existed.
      applyingScroll = true;
      if (applyingTimer !== null) clearTimeout(applyingTimer);
      applyingTimer = setTimeout(finishApplyingScroll, 700);
      scrollToUser(target);
      return;
    }

    const top = scrollTopForRatio(target.scrollY);
    if (lastAppliedTop !== null && Math.abs(top - lastAppliedTop) < 2) return;
    if (Math.abs(window.scrollY - top) < 2) return;

    applyScroll(top);
  }

  function pauseForUserScroll(): void {
    if (!store.userToFollow || store.followPaused) return;
    store.followPaused = true;
  }

  function handleScroll(): void {
    if (applyingScroll || !store.userToFollow || store.followPaused) return;
    if (lastAppliedTop !== null && Math.abs(window.scrollY - lastAppliedTop) < 4) return;

    // The user scrolled on their own; stop hijacking the view.
    pauseForUserScroll();
  }

  function start(): void {
    if (started) return;
    started = true;

    stopFollowWatch = watch(
      () => store.userToFollow,
      (userId) => {
        lastAppliedTop = null;
        store.followPaused = false;

        if (userId) {
          startPolling();
          syncScrollToUser();
          return;
        }

        stopPolling();
      },
    );

    stopPausedWatch = watch(
      () => store.followPaused,
      (paused) => {
        if (!paused && store.userToFollow) syncScrollToUser();
      },
    );

    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("wheel", pauseForUserScroll, { passive: true });
    window.addEventListener("touchmove", pauseForUserScroll, { passive: true });

    if (store.userToFollow) {
      startPolling();
      syncScrollToUser();
    }
  }

  function stop(): void {
    started = false;

    stopFollowWatch?.();
    stopFollowWatch = null;

    stopPausedWatch?.();
    stopPausedWatch = null;

    if (applyingTimer !== null) {
      clearTimeout(applyingTimer);
      applyingTimer = null;
    }

    applyingScroll = false;
    lastAppliedTop = null;
    window.removeEventListener("scroll", handleScroll);
    window.removeEventListener("wheel", pauseForUserScroll);
    window.removeEventListener("touchmove", pauseForUserScroll);
    stopPolling();
  }

  return { start, stop };
}
