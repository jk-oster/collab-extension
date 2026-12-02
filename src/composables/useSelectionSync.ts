import { watch, type WatchStopHandle } from "vue";
import { getWindowTotalHeight, normalizePoint, type PixelPoint } from "@/lib/coordinates";
import { getSelectionText, highlightUsersSelections, clearSelectionHighlights } from "@/lib/selection";
import { onUrlChange } from "@/lib/url";
import { store } from "@/store";
import type { PositionType } from "@/types";

export interface SelectionSync {
  start: () => void;
  stop: () => void;
}

/** Raw pixel position for the configured coordinate space. */
export function getEventPoint(event: MouseEvent, positionType: PositionType): PixelPoint {
  switch (positionType) {
    case "client":
      return { x: event.clientX, y: event.clientY };
    case "screen":
      return { x: event.screenX, y: event.screenY };
    case "page":
    default:
      return { x: event.pageX, y: event.pageY };
  }
}

export function useSelectionSync(): SelectionSync {
  let stopUsersWatch: WatchStopHandle | null = null;
  let stopUrlWatch: (() => void) | null = null;
  let started = false;
  let lastClientPoint: PixelPoint | null = null;
  let lastScreenPoint: PixelPoint | null = null;

  function applyPoint(point: PixelPoint): void {
    const normalized = normalizePoint(point);
    store.mouseX = normalized.x;
    store.mouseY = normalized.y;
  }

  function pointForPositionType(): PixelPoint | null {
    if (store.positionType === "page" && lastClientPoint) {
      return {
        x: lastClientPoint.x + window.scrollX,
        y: lastClientPoint.y + window.scrollY,
      };
    }

    if (store.positionType === "screen") return lastScreenPoint;
    return lastClientPoint;
  }

  function refreshFromLastPoint(): void {
    const point = pointForPositionType();
    if (!point) return;

    applyPoint(point);
  }

  function handleMouseMove(event: MouseEvent): void {
    lastClientPoint = { x: event.clientX, y: event.clientY };
    lastScreenPoint = { x: event.screenX, y: event.screenY };

    const normalized = normalizePoint(getEventPoint(event, store.positionType));
    store.mouseX = normalized.x;
    store.mouseY = normalized.y;
    store.url = window.location.href;
  }

  function updateScrollPosition(): void {
    const scrollableHeight = Math.max(1, getWindowTotalHeight() - window.innerHeight);
    store.scrollY = window.scrollY / scrollableHeight;
  }

  function handleScroll(): void {
    // Page coordinates move with the document even when the mouse does not.
    if (store.positionType === "page") refreshFromLastPoint();
    updateScrollPosition();
  }

  function handleResize(): void {
    refreshFromLastPoint();
    updateScrollPosition();
  }

  function handleMouseUp(): void {
    store.selectedText = getSelectionText();
    store.url = window.location.href;
  }

  function start(): void {
    if (started) return;
    started = true;

    store.url = window.location.href;
    updateScrollPosition();
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleResize);

    stopUrlWatch = onUrlChange((url) => {
      store.url = url;
    });

    stopUsersWatch = watch(
      () => store.users,
      (users) => {
        highlightUsersSelections(users);
      },
    );
  }

  function stop(): void {
    if (!started) return;
    started = false;

    window.removeEventListener("mousemove", handleMouseMove);
    window.removeEventListener("mouseup", handleMouseUp);
    window.removeEventListener("scroll", handleScroll);
    window.removeEventListener("resize", handleResize);

    stopUrlWatch?.();
    stopUrlWatch = null;

    stopUsersWatch?.();
    stopUsersWatch = null;

    clearSelectionHighlights();
  }

  return { start, stop };
}
