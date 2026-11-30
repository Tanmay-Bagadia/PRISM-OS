import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          firebase: [
            'firebase/app',
            'firebase/ai',
            'firebase/auth',
            'firebase/firestore',
            'firebase/app-check',
            'firebase/remote-config',
          ],
          icons: ['lucide-react'],
        },
      },
    },
  },
});
