import { defineConfig } from 'playwright/test';

export default defineConfig({
  testDir: 'browser',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0, // a test that only passes the second time is a defect
  // in the pipeline, each job stops here: with the editor broken, every test waits for its whole timeout. Above the
  // dozen reference images that fail together when the drawing changes on purpose
  maxFailures: process.env.CI ? 20 : 0,
  timeout: 60_000,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    locale: 'en-US', // the editor follows the language of the browser; language.spec.js sets others
    viewport: { width: 1440, height: 900 },
    contextOptions: { reducedMotion: 'reduce' }, // no waiting for animations
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  // every test runs in Chromium. In the other browsers, only the group tagged @browsers: the main actions
  projects: [
    // only Chromium has these permissions
    { name: 'chromium', use: { browserName: 'chromium', permissions: ['clipboard-read', 'clipboard-write'] } },
    { name: 'firefox', use: { browserName: 'firefox' }, grep: /@browsers/ },
    { name: 'webkit', use: { browserName: 'webkit' }, grep: /@browsers/ }, // the engine of Safari
  ],
});
