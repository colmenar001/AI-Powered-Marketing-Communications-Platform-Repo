import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// In `--mode https` the app is reached through Caddy (see the Caddyfile at the repo root), so print that address too.
const httpsBanner = (url) => ({
  name: 'https-banner',
  configureServer(server) {
    const printUrls = server.printUrls.bind(server);
    server.printUrls = () => {
      printUrls();
      console.log(`  \u001b[32m➜\u001b[0m  \u001b[1mHTTPS:\u001b[0m   \u001b[36m${url}\u001b[0m  (open this one; Caddy must be running)`);
    };
  },
});

// `npm run dev` / `npm run build` = the real app (port 5173).
// `npm run build:preview` = one self-contained HTML file for sharing a clickable preview.
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    ...(mode === 'preview' ? [viteSingleFile()] : []),
    ...(mode === 'https' ? [httpsBanner('https://localhost')] : []),
  ],
  server: { port: 5173 },
  test: { environment: 'jsdom', setupFiles: './src/test-setup.js', globals: true },
  build: mode === 'preview' ? { outDir: 'dist-preview' } : {},
}));
