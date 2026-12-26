import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/',
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'lucide-react'],
          'lessons-part1': ['./src/data/part1-lessons.ts'],
          'lessons-part2': ['./src/data/part2-lessons.ts'],
          'lessons-part3': ['./src/data/part3-lessons.ts'],
        },
      },
    },
  },
});
