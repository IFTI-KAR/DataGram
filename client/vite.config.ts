import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const apiTarget = `http://localhost:${process.env.PORT || 3001}`;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
      },
      '/sitemap.xml': apiTarget,
      '/feed.xml': apiTarget,
      '/llms.txt': apiTarget,
      '/opensearch.xml': apiTarget,
      '/robots.txt': apiTarget,
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': [
            'react',
            'react-dom',
            'react-router-dom',
            '@tanstack/react-query',
            'zustand',
          ],
          'ui-vendor': ['framer-motion', 'lucide-react', 'react-virtuoso'],
          'markdown-vendor': ['react-markdown', 'remark-gfm'],
          'docx-vendor': ['docx'],
        },
      },
    },
  },
});
