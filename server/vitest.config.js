import 'dotenv/config';
import { defineConfig } from 'vitest/config';

// Tests always run against a separate database (…/fitcore_test), never the dev DB.
const TEST_DB = process.env.TEST_DATABASE_URL || (process.env.DATABASE_URL || '').replace(/\/fitcore(\?|$)/, '/fitcore_test$1');
process.env.TEST_DATABASE_URL = TEST_DB;

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: './tests/globalSetup.js',
    testTimeout: 60000,
    hookTimeout: 180000,
    fileParallelism: false,
    env: { NODE_ENV: 'test', DATABASE_URL: TEST_DB, ENABLE_CRON: 'false', RAZORPAY_KEY_ID: '', RAZORPAY_KEY_SECRET: '', ANTHROPIC_API_KEY: '' },
  },
});
