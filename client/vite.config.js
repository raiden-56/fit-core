import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// `vite build --mode pages` produces the static GitHub Pages demo (served from /fit-core/).
export default defineConfig(({ mode }) => ({
  base: mode === 'pages' ? '/fit-core/' : '/',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:4000', '/socket.io': { target: 'http://localhost:4000', ws: true } },
  },
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        // Only Three.js gets a dedicated chunk; everything else is split per route automatically.
        manualChunks(id) {
          if (/node_modules[\/](three|@react-three)/.test(id)) return 'three';
          return undefined;
        },
      },
    },
  },
  test: { environment: 'jsdom', setupFiles: './src/test/setup.js', globals: true, pool: 'threads' },
}));
