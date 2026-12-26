import { defineConfig, devices } from '@playwright/test';

const PORT = 6106;
const OUTPUT = 'node_modules/.cache/e2e-storybook';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  use: {
    // A subpath, as on GitHub Pages and GitLab Pages.
    baseURL: `http://localhost:${PORT}/repo/`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: [
      'pnpm build:addon',
      `storybook build --quiet -c e2e/storybook -o ${OUTPUT}`,
      `vite preview --outDir ${OUTPUT} --base /repo/ --port ${PORT} --strictPort`,
    ].join(' && '),
    url: `http://localhost:${PORT}/repo/`,
    timeout: 120_000,
  },
});
