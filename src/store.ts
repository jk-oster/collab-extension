import { watchDebounced } from "@vueuse/core";
import { reactive, ref, type Ref } from "vue";
import {
  PERSISTED_KEYS,
  coercePersistedSettings,
  createDefaultExtensionConfig,
  isPersistedKey,
  pickPersistedSettings,
} from "@/config";
import { migrate, watchExtensionValue, writeSetting, writeSettings } from "@/storage";
import type { ExtensionConfig, PersistedSettings } from "@/types";

/** Debounce for storage writes caused by local store edits. */
const WRITE_DEBOUNCE_MS = 150;
/** Upper bound so continuous edits still reach storage eventually. */
const WRITE_MAX_WAIT_MS = 1000;

/** One reactive store per JS context (content script, popup, background). */
export const store = reactive<ExtensionConfig>(createDefaultExtensionConfig());

/** `true` once the first storage read has been merged into the store. */
export const storeInitialized: Ref<boolean> = ref(false);

let initialization: Promise<void> | null = null;
let persistWatcherStarted = false;
const listeningTargets = new WeakSet<object>();

/**
 * Load persisted settings and start syncing. Safe to call repeatedly; all callers
 * share one initialization promise.
 */
export function initializeStore(): Promise<void> {
  initialization ??= initialize();
  return initialization;
}

async function initialize(): Promise<void> {
  const settings = await migrate();
  Object.assign(store, settings);
  storeInitialized.value = true;
  startPersistWatcher();
  initStorageListeners(store);
}

/** Watch only the persisted keys, so cursor/shape/message churn never hits storage. */
function startPersistWatcher(): void {
  if (persistWatcherStarted) return;
  persistWatcherStarted = true;

  watchDebounced(
    () => pickPersistedSettings(store),
    (settings) => {
      void writeSettings(settings);
    },
    { deep: true, debounce: WRITE_DEBOUNCE_MS, maxWait: WRITE_MAX_WAIT_MS },
  );
}

/**
 * Mirror external storage changes into a target object (the singleton by default).
 * Listeners are registered once per target.
 */
export function initStorageListeners(target: object = store): void {
  if (listeningTargets.has(target)) return;
  listeningTargets.add(target);

  for (const key of PERSISTED_KEYS) {
    watchExtensionValue(key, (newValue) => {
      const settings = coercePersistedSettings({ [key]: newValue });
      (target as Record<string, unknown>)[key] = settings[key];
    });
  }
}

// Compatibility layer for the still-JS components and services

/**
 * Legacy helper: mutate the given object and persist that key when it is persisted.
 * For the singleton the debounced watcher does the write, so no double write.
 */
export function saveToExtStorageAnd<T extends object>(target: T, key: string, value: unknown): T {
  (target as Record<string, unknown>)[key] = value;

  if ((target as object) !== (store as object) && isPersistedKey(key)) {
    void writeSetting(key, value);
  }

  return target;
}

/** Legacy helper: persist every persisted key the given object owns. */
export function saveToExtStorageFrom(target: object): void {
  void writeSettings(pickPersistedSettings(target));
}

/** Legacy helper: merge persisted storage into the given object (the singleton by default). */
export async function loadAllFromExtStorageTo(target: object = store): Promise<void> {
  const settings: PersistedSettings = await migrate();
  Object.assign(target, settings);
}
