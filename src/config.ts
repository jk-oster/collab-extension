import type { ExtensionConfig, PersistedSettings, PositionType } from "@/types";

/** All settings that are written to `browser.storage.sync`, in a stable order. */
export const PERSISTED_KEYS = [
  "sessionId",
  "userId",
  "name",
  "positionType",
  "cursorSize",
  "showSelf",
  "syncOn",
  "updateInterval",
  "showOffCanvas",
  "color",
  "showShapes",
  "showToolbar",
  "menuLeft",
  "menuTop",
] as const satisfies readonly (keyof PersistedSettings)[];

/** Storage cleanup applied on every startup. */
export const MIGRATION = {
  /** Dead keys written by older versions; removed on the next start. */
  obsoleteKeys: ["created"],
} as const;

export const DEFAULT_PERSISTED_SETTINGS: PersistedSettings = {
  sessionId: "",
  userId: "",
  name: "",
  positionType: "page",
  cursorSize: 20,
  showSelf: false,
  syncOn: true,
  updateInterval: 1000,
  showOffCanvas: false,
  color: "#e66465",
  showShapes: true,
  showToolbar: true,
  menuLeft: -1,
  menuTop: -1,
};

export const DEFAULT_EXTENSION_CONFIG: ExtensionConfig = {
  ...DEFAULT_PERSISTED_SETTINGS,
  url: "",
  selectedText: "",
  mouseX: 0,
  mouseY: 0,
  users: [],
  messages: [],
  shapes: [],
  userToFollow: "",
  scrollY: 0,
  followPaused: false,
  connectionState: "idle",
  lastError: "",
};

/** Fresh store seed: defaults with new arrays so no two stores share one array. */
export function createDefaultExtensionConfig(): ExtensionConfig {
  return {
    ...DEFAULT_PERSISTED_SETTINGS,
    url: "",
    selectedText: "",
    mouseX: 0,
    mouseY: 0,
    users: [],
    messages: [],
    shapes: [],
    userToFollow: "",
    scrollY: 0,
    followPaused: false,
    connectionState: "idle",
    lastError: "",
  };
}

export function isPersistedKey(key: string): key is keyof PersistedSettings {
  return (PERSISTED_KEYS as readonly string[]).includes(key);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function readNumber(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const number = Number(value);
    if (Number.isFinite(number)) return number;
  }
  return fallback;
}

function readPositionType(value: unknown): PositionType {
  return value === "client" || value === "page" || value === "screen"
    ? value
    : DEFAULT_PERSISTED_SETTINGS.positionType;
}

/** Merge unknown storage values with the defaults and coerce every primitive. */
export function coercePersistedSettings(value: unknown): PersistedSettings {
  const raw = isRecord(value) ? value : {};

  return {
    sessionId: readString(raw.sessionId, DEFAULT_PERSISTED_SETTINGS.sessionId),
    userId: readString(raw.userId, DEFAULT_PERSISTED_SETTINGS.userId),
    name: readString(raw.name, DEFAULT_PERSISTED_SETTINGS.name),
    positionType: readPositionType(raw.positionType),
    cursorSize: readNumber(raw.cursorSize, DEFAULT_PERSISTED_SETTINGS.cursorSize),
    showSelf: readBoolean(raw.showSelf, DEFAULT_PERSISTED_SETTINGS.showSelf),
    syncOn: readBoolean(raw.syncOn, DEFAULT_PERSISTED_SETTINGS.syncOn),
    updateInterval: readNumber(raw.updateInterval, DEFAULT_PERSISTED_SETTINGS.updateInterval),
    showOffCanvas: readBoolean(raw.showOffCanvas, DEFAULT_PERSISTED_SETTINGS.showOffCanvas),
    color: readString(raw.color, DEFAULT_PERSISTED_SETTINGS.color),
    showShapes: readBoolean(raw.showShapes, DEFAULT_PERSISTED_SETTINGS.showShapes),
    showToolbar: readBoolean(raw.showToolbar, DEFAULT_PERSISTED_SETTINGS.showToolbar),
    menuLeft: readNumber(raw.menuLeft, DEFAULT_PERSISTED_SETTINGS.menuLeft),
    menuTop: readNumber(raw.menuTop, DEFAULT_PERSISTED_SETTINGS.menuTop),
  };
}

function assignSetting<K extends keyof PersistedSettings>(
  target: Partial<PersistedSettings>,
  key: K,
  value: PersistedSettings[K],
): void {
  target[key] = value;
}

/**
 * Project any object (store, popup copy, storage payload) onto the persisted keys.
 * Keys the object does not own are omitted so partial copies cannot reset the rest.
 */
export function pickPersistedSettings(source: object): Partial<PersistedSettings> {
  const coerced = coercePersistedSettings(source);
  const record = source as Record<string, unknown>;
  const result: Partial<PersistedSettings> = {};

  for (const key of PERSISTED_KEYS) {
    if (key in record) {
      assignSetting(result, key, coerced[key]);
    }
  }

  return result;
}
