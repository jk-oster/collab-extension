import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type BrowserContext } from '@playwright/test';

export type Target = 'chrome' | 'firefox';

export interface ExtensionManifest {
  manifest_version: number;
  version?: string;
  icons?: Record<string, string>;
  action?: {
    default_icon?: Record<string, string> | string;
    default_popup?: string;
  };
  browser_action?: {
    default_icon?: Record<string, string> | string;
    default_popup?: string;
  };
  background?: {
    service_worker?: string;
    scripts?: string[];
  };
  content_scripts?: Array<{ js?: string[]; css?: string[] }>;
  browser_specific_settings?: { gecko?: { id?: string } };
}

export interface ExtensionPaths {
  context: BrowserContext;
  extensionId: string;
  popupPath: string;
}

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function distDir(target: Target): string {
  return resolve(repoRoot, 'dist', target);
}

export function manifestPath(target: Target): string {
  return resolve(distDir(target), 'manifest.json');
}

export function readManifest(target: Target): ExtensionManifest {
  return JSON.parse(readFileSync(manifestPath(target), 'utf8')) as ExtensionManifest;
}

function popupPathOf(manifest: ExtensionManifest): string {
  const popup = manifest.action?.default_popup ?? manifest.browser_action?.default_popup;
  if (!popup) throw new Error('Manifest has no action/browser_action default_popup');
  return popup;
}

/** Load the built Chrome extension and resolve its runtime id from the worker URL. */
export async function launchExtension(): Promise<ExtensionPaths> {
  const extensionDir = distDir('chrome');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: [`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`],
  });

  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent('serviceworker', { timeout: 10_000 }));
  const extensionId = new URL(worker.url()).host;

  return { context, extensionId, popupPath: popupPathOf(readManifest('chrome')) };
}
