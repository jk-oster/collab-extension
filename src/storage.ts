import { defineExtensionStorage, type ExtensionStorage } from "@webext-core/storage";
import browser from "webextension-polyfill";
import {
  DEFAULT_PERSISTED_SETTINGS,
  MIGRATION,
  PERSISTED_KEYS,
  coercePersistedSettings,
  isPersistedKey,
} from "@/config";
import type { PersistedSettings } from "@/types";

/**
 * The polyfill's storage area type is not assignable to `chrome.storage.StorageArea`,
 * so the cast is required for `defineExtensionStorage`.
 */
export const extensionStorage: ExtensionStorage<PersistedSettings> = defineExtensionStorage<PersistedSettings>(
  browser.storage.sync as unknown as chrome.storage.StorageArea,
);

/** Read one persisted value. Missing keys resolve to `null`, never `undefined`. */
export async function getExtensionValue<K extends keyof PersistedSettings>(
  key: K,
): Promise<PersistedSettings[K] | null> {
  return extensionStorage.getItem(key);
}

/**
 * Merge storage with the defaults, coerce every value, drop obsolete and unknown keys,
 * and write the cleaned result back only when it differs from what is stored.
 */
export async function migrate(): Promise<PersistedSettings> {
  const stored = (await browser.storage.sync.get()) as Record<string, unknown>;
  const obsoleteKeys = MIGRATION.obsoleteKeys.filter((key) => key in stored);
  const unknownKeys = Object.keys(stored).filter((key) => !isPersistedKey(key));
  const keysToRemove = [...new Set([...obsoleteKeys, ...unknownKeys])];

  if (keysToRemove.length > 0) {
    await browser.storage.sync.remove(keysToRemove);
  }

  const settings = coercePersistedSettings(stored);
  const needsWrite = PERSISTED_KEYS.some((key) => stored[key] !== settings[key]);

  if (needsWrite) {
    await browser.storage.sync.set({ ...settings });
  }

  return settings;
}

/** Defaults-filled persisted settings, without rewriting storage. */
export async function readSettings(): Promise<PersistedSettings> {
  const stored = await browser.storage.sync.get({ ...DEFAULT_PERSISTED_SETTINGS });
  return coercePersistedSettings(stored);
}

export async function writeSettings(settings: Partial<PersistedSettings>): Promise<void> {
  await browser.storage.sync.set(settings);
}

/** Write one known key with the same coercion as a full load. */
export async function writeSetting<K extends keyof PersistedSettings>(key: K, value: unknown): Promise<void> {
  const settings = coercePersistedSettings({ [key]: value });
  await browser.storage.sync.set({ [key]: settings[key] });
}

/** Subscribe to one persisted key. Returns an unsubscribe function. */
export function watchExtensionValue<K extends keyof PersistedSettings>(
  key: K,
  callback: (newValue: PersistedSettings[K] | null, oldValue: PersistedSettings[K] | null) => void,
): () => void {
  return extensionStorage.onChange(key, (newValue, oldValue) => {
    callback(newValue ?? null, oldValue ?? null);
  });
}
