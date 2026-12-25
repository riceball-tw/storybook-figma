import { defineConfig, devices } from '@playwright/test';
import { DEV_URL, STATIC_URL } from './e2e/urls';

const OUTPUT = 'node_modules/.cache/e2e-storybook';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  use: {
    baseURL: STATIC_URL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // Started one after the other, as they share Storybook's cache.
  webServer: [
    {
      command: [
        `storybook build --quiet -c e2e/storybook -o ${OUTPUT}`,
        `vite preview --outDir ${OUTPUT} --base /repo/ --port ${new URL(STATIC_URL).port} --strictPort`,
      ].join(' && '),
      url: STATIC_URL,
      timeout: 120_000,
    },
    {
      command: `storybook dev --quiet --ci -c e2e/storybook --port ${new URL(DEV_URL).port} --exact-port`,
      url: `${DEV_URL}index.json`,
      timeout: 120_000,
    },
  ],
});
