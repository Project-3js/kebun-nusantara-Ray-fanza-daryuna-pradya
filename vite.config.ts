import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** Public files the service worker must cache alongside the built bundle. */
const PUBLIC_SHELL = ['manifest.webmanifest', 'favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];

/**
 * Writes sw.js with the exact list of files in this build. The cache version is a hash of
 * the bundle’s content, so every deploy with changes gets a fresh cache and old ones are
 * removed on activation.
 */
function serviceWorker(): Plugin {
  return {
    name: 'kebun-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle).filter((f) => !f.endsWith('.map') && f !== 'index.html');
      const files = ['./', ...built.map((f) => `./${f}`), ...PUBLIC_SHELL.map((f) => `./${f}`)];
      const hash = createHash('sha256');
      for (const name of Object.keys(bundle).sort()) {
        const item = bundle[name]!;
        hash.update(name);
        hash.update(item.type === 'chunk' ? item.code : typeof item.source === 'string' ? item.source : Buffer.from(item.source));
      }
      const template = readFileSync(new URL('./pwa/sw-template.js', import.meta.url), 'utf8');
      const source = template.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__PRECACHE__', JSON.stringify(files, null, 2));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  plugins: [react(), serviceWorker()],
});
