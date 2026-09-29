// Receipt scan queue (receipts stream): every few seconds, queue scans a
// previous process left "processing" and process anything queued (scans are
// also started right away when created; this picks up the rest).
import { defineJob } from '../core/module.ts';
import { kickReceiptQueue, requeueStale } from '../modules/receipts/processor.ts';

export default defineJob({
  name: 'receipts-ocr',
  everyMs: 5_000,
  async run() {
    await requeueStale();
    kickReceiptQueue();
  },
});
