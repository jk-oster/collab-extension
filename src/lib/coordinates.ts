import { isSameUrl } from "@/lib/url";

export interface PixelPoint {
  x: number;
  y: number;
}

export interface NormalizedPoint {
  x: number;
  y: number;
}

/** Full document height, matching the prototype's definition. */
export function getWindowTotalHeight(): number {
  const htmlElement = document.documentElement;
  const bodyElement = document.body;

  return Math.max(
    htmlElement.clientHeight,
    htmlElement.scrollHeight,
    htmlElement.offsetHeight,
    bodyElement.scrollHeight,
    bodyElement.offsetHeight,
  );
}

/**
 * Normalize pixels to `0..1` the way the extension always has: X against the
 * viewport width, Y against the full document height.
 */
export function normalizePoint(point: PixelPoint): NormalizedPoint {
  return {
    x: point.x / window.innerWidth,
    y: point.y / getWindowTotalHeight(),
  };
}

/** Undo `normalizePoint` for rendering. */
export function denormalizePoint(point: NormalizedPoint): PixelPoint {
  return {
    x: point.x * window.innerWidth,
    y: point.y * getWindowTotalHeight(),
  };
}

export { isSameUrl };
