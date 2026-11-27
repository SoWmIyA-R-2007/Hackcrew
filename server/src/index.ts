import { env } from './env.js';
import { app } from './app.js';
import { describeMongoUri, getDb, isDbUnreachable } from './db.js';
import { startReminderTimer } from './reminders.js';
import { backfillUsernames } from './usernames.js';

app.listen(env.port, () => {
  console.log(`Hackcrew API listening on http://localhost:${env.port}`);
  // Check the database up front so a missing MongoDB is obvious before anyone tries to sign in
  getDb()
    .then(() => {
      console.log(`Connected to MongoDB at ${describeMongoUri()}`);
      console.log(
        env.emailTransport === 'log'
          ? 'Emails are printed here instead of sent (set BREVO_API_KEY or RESEND_API_KEY to send them).'
          : `Emails are sent through ${env.emailTransport === 'brevo' ? 'Brevo' : 'Resend'} from ${env.emailFrom}.`
      );
      startReminderTimer(env.reminderIntervalMinutes);
      backfillUsernames()
        .then((count) => count && console.log(`Gave ${count} existing ${count === 1 ? 'account' : 'accounts'} a username.`))
        .catch((err) => console.error('Could not add usernames:', err instanceof Error ? err.message : err));
    })
    .catch((err) => {
      if (isDbUnreachable(err)) {
        console.error(
          `Cannot reach MongoDB at ${describeMongoUri()}. Start it with "npm run db" (local) or fix MONGODB_URI in .env.local.`
        );
      } else {
        console.error(err instanceof Error ? err.message : err);
      }
    });
});
