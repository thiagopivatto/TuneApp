import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const deezerProxy = {
  '/api/deezer': {
    target: 'https://api.deezer.com',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/api\/deezer/, ''),
  },
};

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Evita realpath(): em unidades de rede o Windows pode devolver outra letra
    // mapeada para o mesmo compartilhamento (ex.: Z: em vez de V:), quebrando o build.
    preserveSymlinks: true,
  },
  server: {
    port: 5173,
    proxy: deezerProxy,
  },
  preview: {
    port: 4173,
    proxy: deezerProxy,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          supabase: ['@supabase/supabase-js'],
          motion: ['framer-motion'],
        },
      },
    },
  },
});
