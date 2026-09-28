// Schema registry: one line per area. Streams append a line for a new area
// file; never reorder the others (docs/MVP.md).
export * from './identity.ts';
export * from './social.ts';
export * from './circles.ts';
export * from './notifications.ts';
export * from './files.ts';
export * from './ledger.ts';
export * from './payments.ts';
export * from './bills.ts';
export * from './receipts.ts';
export * from './capture.ts';
export * from './platform.ts';
export * from './capture-channels.ts';
