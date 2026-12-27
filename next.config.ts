import type { NextConfig } from 'next';
import { networkInterfaces } from 'node:os';

// Phones on the same Wi-Fi may use the development server too.
const lan = Object.values(networkInterfaces()).flat().filter((n) => n && n.family === 'IPv4' && !n.internal).map((n) => n!.address);
const config: NextConfig = {
  output: 'export', reactStrictMode: false, poweredByHeader: false, devIndicators: false, agentRules: false, images: { unoptimized: true }, allowedDevOrigins: lan,
  // Set by scripts/build.mjs. Without them ("next dev", a bare "next build") the game reads /tex and /mdl directly and stays online.
  env: { SENDY_BUILD: process.env.SENDY_BUILD || 'dev', SENDY_ASSET_PATH: process.env.SENDY_ASSET_PATH || '', SENDY_OFFLINE: process.env.SENDY_OFFLINE || '' },
  ...(process.env.SENDY_BUILD ? { generateBuildId: async () => process.env.SENDY_BUILD! } : {}),
};
export default config;
