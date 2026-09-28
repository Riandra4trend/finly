// Scheduled payment reminders (F4): day 1, 3 and 7 by default, per circle
// settings, outside quiet hours. Logic in modules/reminders.
import { defineJob } from '../core/module.ts';
import { runReminders } from '../modules/reminders/index.ts';

export default defineJob({
  name: 'settlement-reminders',
  everyMs: 15 * 60 * 1000,
  async run() {
    await runReminders();
  },
});
