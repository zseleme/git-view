import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    global: 'globalThis',
  },
  resolve: {
    alias: {
      buffer: 'buffer/',
    },
  },
  optimizeDeps: {
    include: ['buffer', 'isomorphic-git', 'diff', 'highlight.js'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          git: ['isomorphic-git', 'buffer'],
          diff: ['diff'],
          hljs: ['highlight.js'],
          icons: ['lucide-react'],
        },
      },
    },
  },
});
