import type { CSSProperties } from "vue";
import {
  denormalizePoint,
  getWindowTotalHeight,
  normalizePoint,
  type NormalizedPoint,
  type PixelPoint,
} from "@/lib/coordinates";
import { getRandId } from "@/lib/id";
import { withAlpha } from "@/lib/color";
import { isSameUrl } from "@/lib/url";
import type { Shape } from "@/types";

/** Normalized rectangle: ratios of the viewport width (`left`/`width`) and document height (`top`/`height`). */
export interface ShapeRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type ResizeDirection = "right" | "bottom" | "both";

/** Who and which page a new shape belongs to. */
export interface ShapeOwner {
  user: string;
  color: string;
  url: string;
}

/** Smallest shape a draw or resize can produce, as a ratio of the page size. */
export const MIN_SHAPE_WIDTH = 0.01;
export const MIN_SHAPE_HEIGHT = 0.003;

/** A click without a real drag must not create a shape. */
export const MIN_DRAW_PIXELS = 4;

/** Normalize a page-space point exactly like the prototype: `x / innerWidth`, `y / documentHeight`. */
export function normalizePagePoint(point: PixelPoint): NormalizedPoint {
  return normalizePoint(point);
}

/** Inverse of `normalizePagePoint`, used for rendering. */
export function denormalizePagePoint(point: NormalizedPoint): PixelPoint {
  return denormalizePoint(point);
}

/** Convert a drag delta in client pixels into the normalized coordinate space. */
export function normalizeDelta(delta: PixelPoint): NormalizedPoint {
  return normalizePoint(delta);
}

/** True when two rects are geometrically identical, e.g. a click that did not move the shape. */
export function isSameRect(a: ShapeRect, b: ShapeRect): boolean {
  return a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height;
}

/** The four stored geometry fields of a shape. */
export function getShapeRect(shape: Shape): ShapeRect {
  return {
    left: shape.left,
    top: shape.top,
    width: shape.width,
    height: shape.height,
  };
}

/** Positive rectangle between two page-space points, clamped to the minimum/finite shape size. */
export function rectFromPagePoints(start: PixelPoint, end: PixelPoint): ShapeRect {
  const topLeft = normalizePagePoint({ x: Math.min(start.x, end.x), y: Math.min(start.y, end.y) });
  const bottomRight = normalizePagePoint({ x: Math.max(start.x, end.x), y: Math.max(start.y, end.y) });

  const left = clampValue(topLeft.x, 0, 1);
  const top = clampValue(topLeft.y, 0, 1);

  return {
    left,
    top,
    width: clampValue(bottomRight.x - topLeft.x, MIN_SHAPE_WIDTH, Math.max(MIN_SHAPE_WIDTH, 1 - left)),
    height: clampValue(
      bottomRight.y - topLeft.y,
      MIN_SHAPE_HEIGHT,
      Math.max(MIN_SHAPE_HEIGHT, 1 - top),
    ),
  };
}

/** Build a new shape document from the drag that drew it. */
export function isDrawTooSmall(start: PixelPoint, end: PixelPoint): boolean {
  return Math.abs(end.x - start.x) < MIN_DRAW_PIXELS || Math.abs(end.y - start.y) < MIN_DRAW_PIXELS;
}

/** Build a new shape document from the drag that drew it. */
export function createShapeFromPoints(start: PixelPoint, end: PixelPoint, owner: ShapeOwner): Shape {
  return {
    id: getRandId(),
    user: owner.user,
    url: owner.url,
    color: owner.color,
    date: Date.now(),
    ...rectFromPagePoints(start, end),
  };
}

/** Move a shape by a normalized delta, keeping it inside the page. */
export function applyDrag(rect: ShapeRect, delta: NormalizedPoint): ShapeRect {
  return {
    ...rect,
    left: clampValue(rect.left + delta.x, 0, Math.max(0, 1 - rect.width)),
    top: clampValue(rect.top + delta.y, 0, Math.max(0, 1 - rect.height)),
  };
}

/** Grow/shrink a shape from one of the three handles, never below the minimum or past the page edge. */
export function applyResize(
  rect: ShapeRect,
  direction: ResizeDirection,
  delta: NormalizedPoint,
): ShapeRect {
  const width = direction === "right" || direction === "both" ? rect.width + delta.x : rect.width;
  const height = direction === "bottom" || direction === "both" ? rect.height + delta.y : rect.height;

  return {
    ...rect,
    width: clampValue(width, MIN_SHAPE_WIDTH, Math.max(MIN_SHAPE_WIDTH, 1 - rect.left)),
    height: clampValue(height, MIN_SHAPE_HEIGHT, Math.max(MIN_SHAPE_HEIGHT, 1 - rect.top)),
  };
}

/** Absolute page position and size for the overlay; the host sits at the document origin. */
export function shapeStyle(shape: Shape): CSSProperties {
  const point = denormalizePagePoint({ x: shape.left, y: shape.top });

  return {
    position: "absolute",
    left: `${Math.round(point.x)}px`,
    top: `${Math.round(point.y)}px`,
    width: `${Math.round(shape.width * window.innerWidth)}px`,
    height: `${Math.round(shape.height * getWindowTotalHeight())}px`,
    backgroundColor: withAlpha(shape.color, 0.18),
    borderColor: shape.color,
    color: "var(--col-ex-text)",
  };
}

/** Shapes are scoped to the exact page they were drawn on. */
export function filterShapesForUrl(shapes: Shape[], url = window.location.href): Shape[] {
  return shapes.filter((shape) => Boolean(shape.id) && isSameUrl(shape.url, url));
}

/** Cloneable shape document, safe for the structured-clone boundary of the messaging layer. */
export function toShapeDocument(shape: Shape): Shape {
  return {
    id: shape.id,
    user: shape.user,
    url: shape.url,
    left: shape.left,
    top: shape.top,
    width: shape.width,
    height: shape.height,
    date: shape.date,
    color: shape.color,
    text: shape.text ?? "",
  };
}

function clampValue(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}
