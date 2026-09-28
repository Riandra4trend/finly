// Hourly: deletes the encrypted raw text of captures past their retention
// (CAPTURE_RAW_RETENTION_DAYS, default 7); only structured data remains (F1).
import { log } from '../core/context.ts';
import { defineJob } from '../core/module.ts';
import { purgeExpiredRaw } from '../modules/review-inbox/service.ts';

export default defineJob({
  name: 'capture-retention',
  everyMs: 60 * 60 * 1000,
  async run() {
    const purged = await purgeExpiredRaw();
    if (purged > 0) log().info({ purged }, 'capture raw text purged');
  },
});
