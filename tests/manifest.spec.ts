import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import {
  distDir,
  manifestPath,
  readManifest,
  repoRoot,
  type ExtensionManifest,
  type Target,
} from './helpers';

const TARGETS: Target[] = ['chrome', 'firefox'];

function collectIconPaths(manifest: ExtensionManifest): string[] {
  const icons = [manifest.icons, manifest.action?.default_icon, manifest.browser_action?.default_icon];

  return icons.flatMap((entry) =>
    typeof entry === 'string' ? [entry] : Object.values(entry ?? {}),
  );
}

function referencedFiles(manifest: ExtensionManifest): string[] {
  const paths = collectIconPaths(manifest);

  if (manifest.background?.service_worker) paths.push(manifest.background.service_worker);
  paths.push(...(manifest.background?.scripts ?? []));

  for (const contentScript of manifest.content_scripts ?? []) {
    paths.push(...(contentScript.js ?? []));
  }

  const popup = manifest.action?.default_popup ?? manifest.browser_action?.default_popup;
  if (popup) paths.push(popup);

  return [...new Set(paths)];
}

const missingManifests = TARGETS.map(manifestPath).filter((path) => !existsSync(path));
const built = missingManifests.length === 0;

test('preflight: both build outputs exist', () => {
  expect(
    missingManifests,
    [
      'Missing build output. Run `pnpm build` (or `pnpm build:firefox` in addition to',
      '`pnpm build:chrome`) before running the e2e suite. Missing:',
      ...missingManifests,
    ].join('\n'),
  ).toEqual([]);
});

test.describe('chrome manifest', () => {
  test.skip(!built, 'build output missing');

  test('is MV3 with an action and service worker', () => {
    const manifest = readManifest('chrome');

    expect(manifest.manifest_version).toBe(3);
    expect(manifest.action).toBeDefined();
    expect(manifest.background?.service_worker).toMatch(/\.js$/);
  });

  test('references only existing files and no content-script CSS', () => {
    const manifest = readManifest('chrome');
    const missing = referencedFiles(manifest).filter(
      (path) => !existsSync(resolve(distDir('chrome'), path)),
    );

    expect(missing, `Chrome manifest references missing files: ${missing.join(', ')}`).toEqual([]);
    for (const contentScript of manifest.content_scripts ?? []) {
      expect(contentScript.css).toBeUndefined();
    }
  });

  test('version matches package.json', () => {
    const { version } = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8')) as {
      version: string;
    };

    expect(readManifest('chrome').version).toBe(version);
  });
});

test.describe('firefox manifest', () => {
  test.skip(!built, 'build output missing');

  test('is MV2 with a browser action, background scripts and gecko settings', () => {
    const manifest = readManifest('firefox');

    expect(manifest.manifest_version).toBe(2);
    expect(manifest.browser_action).toBeDefined();
    expect(manifest.background?.scripts?.length).toBeGreaterThan(0);
    expect(manifest.browser_specific_settings?.gecko?.id).toBeTruthy();
  });

  test('references only existing files and no content-script CSS', () => {
    const manifest = readManifest('firefox');
    const missing = referencedFiles(manifest).filter(
      (path) => !existsSync(resolve(distDir('firefox'), path)),
    );

    expect(missing, `Firefox manifest references missing files: ${missing.join(', ')}`).toEqual([]);
    for (const contentScript of manifest.content_scripts ?? []) {
      expect(contentScript.css).toBeUndefined();
    }
  });

  test('version matches package.json', () => {
    const { version } = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8')) as {
      version: string;
    };

    expect(readManifest('firefox').version).toBe(version);
  });
});
