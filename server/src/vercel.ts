/*
 * Entry point on Vercel: the same Express app, run as one serverless function for every /api request.
 * Vercel serves the built React site itself, and starts nothing in the background, so reminder emails come
 * from Vercel Cron calling /api/cron/reminders (see scripts/build-vercel.mjs)
 */
import { app } from './app.js';
import { backfillUsernames } from './usernames.js';

// Accounts from before usernames existed get one; a quick no-op once they all have one
backfillUsernames().catch((err) => console.error('Could not add usernames:', err instanceof Error ? err.message : err));

export default app;
