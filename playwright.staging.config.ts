import { defineConfig } from '@playwright/test';

// Staging config for K0a. Run only through the npm scripts (staging:seed,
// test:staging): they go through scripts/staging/env.mjs, which loads
// .env.staging and refuses any database that is not local :5434/mmo_staging.
// This file re-checks the target so a direct `npx playwright test -c ...`
// cannot reach the shared Neon database from .env.test.
const problems: string[] = [];
if (process.env.NODE_ENV !== 'staging') problems.push('NODE_ENV is not staging');
if (!['127.0.0.1', 'localhost'].includes(process.env.DB_HOST ?? '')) problems.push('DB_HOST is not local');
if (process.env.DB_PORT !== '5434') problems.push('DB_PORT is not 5434');
if (process.env.DB_DATABASE !== 'mmo_staging') problems.push('DB_DATABASE is not mmo_staging');
if (problems.length) {
  throw new Error(
    `[staging guard] ${problems.join('; ')}. Use npm run test:staging or npm run staging:seed.`,
  );
}

const PORT = process.env.PORT ?? '4100';
const BASE_URL = `http://127.0.0.1:${PORT}/api/`;

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report-staging' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'off',
    extraHTTPHeaders: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
  },
  projects: [
    { name: 'seed', testMatch: /staging[\\/]seed\.staging\.ts$/ },
    { name: 'api', testIgnore: /staging[\\/]/ },
  ],
  webServer: {
    command: 'npm run start',
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 180_000,
    // Inherits the staging env injected by scripts/staging/env.mjs.
    env: { NODE_ENV: 'staging', PORT },
  },
});
