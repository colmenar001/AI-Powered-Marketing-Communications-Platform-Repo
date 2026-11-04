import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run dev` / `npm run build` = the real app (port 5173).
// `npm run build:preview` = one self-contained HTML file for sharing a clickable preview.
export default defineConfig(({ mode }) => ({
  plugins: mode === 'preview' ? [react(), viteSingleFile()] : [react()],
  server: { port: 5173 },
  build: mode === 'preview' ? { outDir: 'dist-preview' } : {},
}));
