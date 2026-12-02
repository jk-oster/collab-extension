import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import type { Plugin } from 'postcss';
import vue from '@vitejs/plugin-vue';
import webExtension, { readJsonFile } from 'vite-plugin-web-extension';

const rootDir = dirname(fileURLToPath(import.meta.url));
const target = process.env.TARGET === 'firefox' ? 'firefox' : 'chrome';

const chromiumBinary =
  process.env.CHROME_BINARY ?? (existsSync('/usr/bin/chromium-browser') ? '/usr/bin/chromium-browser' : undefined);

// Shadow DOM inherits the host root font size; rem→em keeps the UI scale, with :host as the 16px base.
const REM_REGEX = /(\d*\.?\d+\s?)rem\b/gi;
const remToEm: Plugin = {
  postcssPlugin: 'rem-to-em',
  Declaration(decl) {
    decl.value = decl.value.replace(REM_REGEX, '$1em');
  },
  AtRule: {
    media(atRule) {
      atRule.params = atRule.params.replace(REM_REGEX, '$1em');
    },
  },
};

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
  css: {
    postcss: {
      plugins: [remToEm],
    },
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
