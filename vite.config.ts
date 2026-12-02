import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import webExtension, { readJsonFile } from 'vite-plugin-web-extension';

const rootDir = dirname(fileURLToPath(import.meta.url));
const target = process.env.TARGET === 'firefox' ? 'firefox' : 'chrome';

const chromiumBinary =
  process.env.CHROME_BINARY ?? (existsSync('/usr/bin/chromium-browser') ? '/usr/bin/chromium-browser' : undefined);

function generateManifest() {
  const manifest = readJsonFile('src/manifest.json');
  const pkg = readJsonFile('package.json');

  return {
    ...manifest,
    version: pkg.version,
  };
}

// Leave build.rollupOptions/rolldownOptions unset: the plugin owns them on Vite 8.
export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(rootDir, 'src'),
    },
  },
  build: {
    outDir: `dist/${target}`,
    emptyOutDir: true,
  },
  plugins: [
    vue(),
    webExtension({
      browser: target,
      manifest: generateManifest,
      watchFilePaths: ['package.json', 'src/manifest.json'],
      webExtConfig: {
        target: target === 'firefox' ? 'firefox-desktop' : 'chromium',
        ...(target === 'chrome' && chromiumBinary ? { chromiumBinary } : {}),
      },
    }),
  ],
});
