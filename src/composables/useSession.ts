import { watch, type WatchStopHandle } from "vue";
import { getRandId } from "@/lib/id";
import { startSession } from "@/lib/session-actions";
import { initSessionListeners, updatePosition } from "@/session";
import { initializeStore, saveToExtStorageAnd, store } from "@/store";

/** Faster polling only multiplies writes; never go below this. */
export const MIN_UPDATE_INTERVAL_MS = 100;

const FALLBACK_UPDATE_INTERVAL_MS = 1000;

interface PositionSnapshot {
  mouseX: number;
  mouseY: number;
  scrollY: number;
  selectedText: string;
  url: string;
}

export interface SessionLifecycle {
  start: () => Promise<void>;
  restartPositionSync: () => void;
  stop: () => void;
}

export function useSession(): SessionLifecycle {
  let positionTimer: ReturnType<typeof setInterval> | null = null;
  let lastPosition: PositionSnapshot | null = null;
  let detachSessionListeners: (() => void) | null = null;
  let stopStateWatch: WatchStopHandle | null = null;
  let started = false;

  function currentPosition(): PositionSnapshot {
    return {
      mouseX: store.mouseX,
      mouseY: store.mouseY,
      scrollY: store.scrollY,
      selectedText: store.selectedText,
      url: store.url,
    };
  }

  function hasPositionChanged(): boolean {
    if (lastPosition === null) return true;

    return (
      lastPosition.mouseX !== store.mouseX ||
      lastPosition.mouseY !== store.mouseY ||
      lastPosition.scrollY !== store.scrollY ||
      lastPosition.selectedText !== store.selectedText ||
      lastPosition.url !== store.url
    );
  }

  function sendPosition(): void {
    if (!store.sessionId || !store.userId || !store.name || !store.syncOn) return;
    if (!hasPositionChanged()) return;

    lastPosition = currentPosition();
    void updatePosition().catch((error: unknown) => {
      console.error("[session] Failed to sync the cursor position", error);
    });
  }

  function restartPositionSync(): void {
    if (positionTimer !== null) {
      clearInterval(positionTimer);
      positionTimer = null;
    }

    lastPosition = currentPosition();

    if (!started || !store.sessionId) return;

    positionTimer = setInterval(sendPosition, getUpdateInterval());
  }

  async function start(): Promise<void> {
    if (started) return;

    await initializeStore();

    if (!store.userId) {
      saveToExtStorageAnd(store, "userId", getRandId());
    }

    detachSessionListeners = initSessionListeners();
    started = true;

    stopStateWatch = watch(
      [() => store.sessionId, () => store.updateInterval],
      () => restartPositionSync(),
    );

    restartPositionSync();

    if (store.sessionId && store.userId && store.name) {
      void startSession().catch((error: unknown) => {
        console.error("[session] Failed to rejoin the stored session", error);
      });
    }
  }

  function stop(): void {
    started = false;

    if (positionTimer !== null) {
      clearInterval(positionTimer);
      positionTimer = null;
    }

    stopStateWatch?.();
    stopStateWatch = null;

    detachSessionListeners?.();
    detachSessionListeners = null;
  }

  return { start, restartPositionSync, stop };
}

function getUpdateInterval(): number {
  const interval = store.updateInterval;

  if (!Number.isFinite(interval) || interval <= 0) return FALLBACK_UPDATE_INTERVAL_MS;

  return Math.max(MIN_UPDATE_INTERVAL_MS, interval);
}
