/** Normalize #rgb/#rrggbb to #rrggbb; returns null for anything else. */
export function normalizeHexColor(value: string): string | null {
  const match = value.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!match) return null;

  const hex = match[1];
  if (hex.length === 3) {
    return `#${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`.toLowerCase();
  }

  return `#${hex}`.toLowerCase();
}

/**
 * Pick black or white text for an arbitrary user color. Falls back to white for
 * invalid colors, matching the previous badge behavior.
 */
export function readableTextColor(background: string, dark = "#1e1e1e", light = "#ffffff"): string {
  const hex = normalizeHexColor(background);
  if (!hex) return light;

  const red = Number.parseInt(hex.slice(1, 3), 16);
  const green = Number.parseInt(hex.slice(3, 5), 16);
  const blue = Number.parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * red + 0.587 * green + 0.114 * blue) / 255;

  return luminance > 0.62 ? dark : light;
}

/** Author-color fill with transparency for page annotations. */
export function withAlpha(color: string, alpha: number): string {
  const hex = normalizeHexColor(color);
  if (!hex) return `rgb(132 80 231 / ${alpha})`;

  const red = Number.parseInt(hex.slice(1, 3), 16);
  const green = Number.parseInt(hex.slice(3, 5), 16);
  const blue = Number.parseInt(hex.slice(5, 7), 16);
  return `rgb(${red} ${green} ${blue} / ${alpha})`;
}
