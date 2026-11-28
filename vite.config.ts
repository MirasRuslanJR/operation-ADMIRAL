import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  server: { port: 5173, host: true },
  preview: { port: 4173, host: true },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('commonjsHelpers') || id.includes('preload-helper') || /node_modules[\/](react|react-dom|scheduler|use-sync-external-store|zustand|@babel[\/]runtime)[\/]/.test(id)) return 'vendor';
          if (/node_modules[\/](three|@react-three)[\/]/.test(id)) return 'three';
          if (/node_modules[\/]framer-motion[\/]/.test(id)) return 'motion';
          return undefined;
        },
      },
    },
  },
  test: { environment: 'node', testTimeout: 30000 },
} as any);
