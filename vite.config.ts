import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import svgr from 'vite-plugin-svgr';
import { execSync } from 'node:child_process';

// Revision shown on the page: GitHub Actions provides GITHUB_SHA, local builds ask git
function buildRevision(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA;
  try {
    return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
}

// https://vite.dev/config/
export default defineConfig({
  define: {
    __BUILD_REVISION__: JSON.stringify(buildRevision()),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    svgr(),
    {
      name: 'suppress-wasm-warnings',
      configResolved(config) {
        // oxlint-disable-next-line typescript/unbound-method
        const originalWarn = config.logger.warn;
        config.logger.warn = (msg, options) => {
          // Suppress WASM runtime externalization warnings
          if (msg.includes('externalized for browser compatibility') && msg.includes('wasm-runtime.js')) {
            return;
          }
          originalWarn(msg, options);
        };
      },
    },
  ],
  worker: {
    format: 'es',
  },
  test: {
    exclude: ['**/node_modules/**', '**/dist/**', 'tests/**'],
    server: {
      deps: {
        // Its ESM build uses extensionless imports that Node cannot resolve on its own
        inline: ['@katana-project/zip'],
      },
    },
  },
  server: {
    headers: {
      // E2E tests will fail on WebKit if caching enabled.
      // Only seem to be a problem in localhost.
      // https://predr.ag/blog/debugging-safari-if-at-first-you-succeed/
      'Cache-Control': 'no-store',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
  preview: {
    headers: {
      // Same headers the production host must send (SharedArrayBuffer needs cross-origin isolation)
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
  build: {
    chunkSizeWarningLimit: 10000,
    rollupOptions: {
      onwarn(warning, warn) {
        // Suppress "Module externalized for browser compatibility" warnings for WASM runtime files
        if (warning.code === 'MODULE_EXTERNALIZED' && warning.message?.includes('wasm-runtime.js')) {
          return;
        }
        warn(warning);
      },
      output: {
        manualChunks(id) {
          if (id.includes('@xyflow/react') || id.includes('dagre')) {
            return 'inheritance';
          }
          if (id.includes('monaco-editor')) {
            return 'monaco';
          }
        },
      },
    },
  },
});
