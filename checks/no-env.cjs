// Validation must use explicit synthetic settings, never Next's automatic .env loader.
const envPath = require.resolve('@next/env');
const env = require(envPath);
require.cache[envPath].exports = {
  ...env,
  loadEnvConfig: () => ({ combinedEnv: process.env, parsedEnv: {}, loadedEnvFiles: [] }),
};
