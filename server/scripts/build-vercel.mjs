/*
 * Packages the app for Vercel (Build Output API v3) after `npm run build`:
 *   .vercel/output/static/              the built React site, served by Vercel's CDN
 *   .vercel/output/functions/api.func/  the Express app bundled into one file, run for every /api request
 *   .vercel/output/config.json          routing, cache headers and the daily reminder cron
 *
 * Run by `npm run vercel-build`, which Vercel calls (see vercel.json).
 * VERCEL_FUNCTION_REGION picks where the API runs; keep it near your MongoDB Atlas cluster (default bom1, Mumbai).
 */
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const out = `${root}.vercel/output/`;
const clientDist = `${root}client/dist/`;
const fn = `${out}functions/api.func/`;
const region = process.env.VERCEL_FUNCTION_REGION || 'bom1';

if (!existsSync(`${clientDist}index.html`)) {
  console.error('client/dist is missing. Run "npm run build" first (or "npm run vercel-build", which does both).');
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(fn, { recursive: true });
cpSync(clientDist, `${out}static/`, { recursive: true });

await build({
  entryPoints: [`${root}server/src/vercel.ts`],
  outfile: `${fn}index.mjs`,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  // Express and its dependencies are CommonJS and call require() for Node's own modules
  banner: { js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);" },
  // Optional MongoDB add-ons the app does not use; the driver works without them
  external: [
    'kerberos',
    '@mongodb-js/zstd',
    '@aws-sdk/credential-providers',
    'gcp-metadata',
    'snappy',
    'socks',
    'aws4',
    'mongodb-client-encryption',
  ],
  logLevel: 'warning',
});

writeFileSync(
  `${fn}.vc-config.json`,
  JSON.stringify(
    {
      runtime: 'nodejs22.x',
      handler: 'index.mjs',
      launcherType: 'Nodejs',
      shouldAddHelpers: false,
      supportsResponseStreaming: true,
      maxDuration: 30,
      regions: [region],
    },
    null,
    2
  )
);

writeFileSync(
  `${out}config.json`,
  JSON.stringify(
    {
      version: 3,
      routes: [
        // Built code has the content hash in its name, so it never changes
        { src: '^/assets/(.*)$', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
        // The page, service worker and manifest are checked on every load, so a new deploy reaches people at once
        { src: '^/(sw\\.js|manifest\\.webmanifest|index\\.html)$', headers: { 'Cache-Control': 'no-cache' }, continue: true },
        // Every API request goes to the Express function, which sees the original path
        { src: '^/api(/.*)?$', dest: '/api' },
        { handle: 'filesystem' },
        // A missing code file (an old version's) is a real 404, so the app can tell it was updated
        { src: '^/assets/.*$', status: 404, headers: { 'Cache-Control': 'no-store' } },
        // Any other path is a page of the app
        { src: '^/.*$', dest: '/index.html', headers: { 'Cache-Control': 'no-cache' } },
      ],
      // Vercel calls this with "Authorization: Bearer <CRON_SECRET>". Daily at 08:00 India time (02:30 UTC),
      // the most the free Hobby plan allows; reminders are 7, 3 and 1 days before a deadline, so daily is enough
      crons: [{ path: '/api/cron/reminders', schedule: '30 2 * * *' }],
    },
    null,
    2
  )
);

console.log(`Vercel output written to .vercel/output (API region ${region})`);
