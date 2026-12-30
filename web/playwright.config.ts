import { defineConfig, devices } from '@playwright/test';

const localURL = process.env.AKWA_TEST_URL;

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  use: { baseURL: localURL ?? 'http://127.0.0.1:3210', locale: 'fr-FR',
    channel: process.env.AKWA_TEST_CHROME === '1' ? 'chrome' : undefined },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], locale: 'fr-FR' } },
    { name: 'mobile', use: { ...devices['Pixel 7'], locale: 'fr-FR' } },
  ],
  webServer: localURL ? undefined : {
    command: 'python3 -m http.server 3210 --bind 127.0.0.1 --directory out',
    url: 'http://127.0.0.1:3210',
    reuseExistingServer: !process.env.CI,
  },
});
