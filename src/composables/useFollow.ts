import { watch, type WatchStopHandle } from "vue";
import { findFollowTarget, scrollToUser } from "@/lib/scroll";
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

  function syncScrollToUser(): void {
    if (!store.userToFollow) {
      stopPolling();
      return;
    }

    const target = findFollowTarget(store.users, store.userToFollow);

    if (target === null || !isSameUrl(target.url)) {
      store.userToFollow = "";
      stopPolling();
      return;
    }

    scrollToUser(target);
  }

  function start(): void {
    if (started) return;
    started = true;

    stopFollowWatch = watch(
      () => store.userToFollow,
      (userId) => {
        if (userId) {
          startPolling();
          return;
        }

        stopPolling();
      },
    );

    if (store.userToFollow) {
      startPolling();
    }
  }

  function stop(): void {
    started = false;

    stopFollowWatch?.();
    stopFollowWatch = null;

    stopPolling();
  }

  return { start, stop };
}
