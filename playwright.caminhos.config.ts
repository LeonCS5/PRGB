import { defineConfig } from '@playwright/test';

// E2E of the landing with EVERYTHING configured: the ranking (and so the online pair and the account) and a browser
// with history. The ranking only exists in a build that has the two Supabase variables, so this config builds its own
// bundle with FAKE values in the environment of the build process (nothing real: the URL points at a closed local port
// and every request outside the preview server is aborted by e2e/fixtures.ts). `npm run e2e:caminhos`.
const PORT = 4175;
const baseURL = `http://127.0.0.1:${PORT}`;
const channel = process.env.PW_CHANNEL ?? (process.env.CI ? undefined : 'msedge');

export default defineConfig({
  testDir: './e2e/caminhos',
  testMatch: '**/*.e2e.ts',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL,
    trace: 'on-first-retry',
    serviceWorkers: 'block',
    permissions: ['microphone'],
    locale: 'pt-BR',
    launchOptions: {
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required']
    }
  },
  projects: [{ name: 'chromium', use: { channel, viewport: { width: 1366, height: 768 } } }],
  webServer: {
    command: `npx vite build --outDir dist-e2e-caminhos --emptyOutDir && npx vite preview --outDir dist-e2e-caminhos --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      VITE_SUPABASE_URL: 'http://127.0.0.1:9',
      VITE_SUPABASE_ANON_KEY: 'sb_publishable_fake_for_tests_only'
    }
  }
});
