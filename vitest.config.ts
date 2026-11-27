import path from 'node:path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const root = path.resolve(__dirname);

export default defineConfig({
  plugins: [react()],
  // Nunca carregar .env.local nos testes: ele contem credenciais reais do Supabase
  // e os testes precisam ser hermeticos (sem rede, sem nuvem).
  envDir: path.join(root, 'tests', '.no-env'),
  resolve: {
    preserveSymlinks: true,
    alias: [
      // As Edge Functions (Deno) importam o supabase-js por URL; nos testes usamos um mock controlavel.
      {
        find: /^https:\/\/esm\.sh\/@supabase\/supabase-js@2$/,
        replacement: path.join(root, 'tests', 'mocks', 'esm-supabase-js.ts'),
      },
    ],
  },
  test: {
    environment: 'jsdom',
    globals: true,
    css: false,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    env: {
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_ANON_KEY: '',
    },
    clearMocks: true,
    testTimeout: 15000,
    coverage: {
      provider: 'v8',
      all: true,
      include: ['src/**/*.{ts,tsx}', 'supabase/functions/**/*.ts'],
      exclude: ['src/**/*.d.ts'],
      reporter: ['text', 'text-summary', 'html', 'lcov', 'json-summary'],
      reportsDirectory: './coverage',
      thresholds: {
        statements: 100,
        branches: 100,
        functions: 100,
        lines: 100,
      },
    },
  },
});
