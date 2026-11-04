import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run dev` = the public CIS News site on port 5174.
// `npm run build:preview` = one self-contained HTML file for sharing a preview.
export default defineConfig(({ mode }) => ({
  plugins: mode === 'preview' ? [react(), viteSingleFile()] : [react()],
  server: { port: 5174 },
  build: mode === 'preview' ? { outDir: 'dist-preview' } : {},
}));
