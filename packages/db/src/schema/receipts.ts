// OCR jobs and receipt extractions (F3 scanning; tesseract.js plus rule-based parsing in the MVP).
import type { OcrTextResult } from '@finly/validation';
import { boolean, index, integer, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { bills } from './bills.ts';
import { createdAt, pk, ts, updatedAt } from './_columns.ts';
import { files } from './files.ts';
import { users } from './identity.ts';

export type OcrJobStatus = 'queued' | 'processing' | 'done' | 'failed' | 'cancelled';

export const ocrJobs = pgTable(
  'ocr_jobs',
  {
    id: pk(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    fileId: uuid('file_id')
      .notNull()
      .references(() => files.id),
    purpose: text('purpose').$type<'receipt' | 'proof' | 'capture'>().notNull(),
    status: text('status').$type<OcrJobStatus>().notNull().default('queued'),
    /** 0..100 */
    progress: integer('progress').notNull().default(0),
    result: jsonb('result').$type<OcrTextResult>(),
    /** Error code only; never OCR text. */
    error: text('error'),
    engine: text('engine'),
    latencyMs: integer('latency_ms'),
    startedAt: ts('started_at'),
    finishedAt: ts('finished_at'),
    createdAt: createdAt(),
  },
  (t) => [index('ocr_jobs_user_idx').on(t.userId, t.createdAt)],
);

export const receiptExtractions = pgTable(
  'receipt_extractions',
  {
    id: pk(),
    billId: uuid('bill_id').references(() => bills.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    fileId: uuid('file_id')
      .notNull()
      .references(() => files.id),
    ocrJobId: uuid('ocr_job_id').references(() => ocrJobs.id),
    /** For "same image" duplicate warnings (F3). */
    imageSha256: text('image_sha256').notNull(),
    status: text('status').$type<OcrJobStatus>().notNull().default('queued'),
    /** Parsed receipt (items, charges, totals) validated against a schema before use. */
    parsed: jsonb('parsed').$type<Record<string, unknown>>(),
    /** Validation report: reconciliation, warnings. */
    validation: jsonb('validation').$type<Record<string, unknown>>(),
    /** User corrections, for later accuracy measurement. */
    corrections: jsonb('corrections').$type<Record<string, unknown>>(),
    engine: text('engine'),
    latencyMs: integer('latency_ms'),
    // Receipts stream additions (MVP). `fileId` is the first photo until
    // processing ends, then the normalized (stitched) image the review shows.
    /** Uploaded photos (files, purpose "receipt"), top to bottom. */
    pageFileIds: jsonb('page_file_ids').$type<string[]>().notNull().default([]),
    /** sha256 of each photo, for duplicate warnings. */
    pageSha256s: jsonb('page_sha256s').$type<string[]>().notNull().default([]),
    /** Size of the normalized image; OCR boxes are in its pixels. */
    imageWidth: integer('image_width'),
    imageHeight: integer('image_height'),
    /** Send an in-app notification when processing ends (offline-queued captures). */
    notifyWhenDone: boolean('notify_when_done').notNull().default(false),
    /** When the reviewed draft was written to the bill (PUT /v1/bills/:id/draft). */
    appliedAt: ts('applied_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('receipt_extractions_bill_idx').on(t.billId), index('receipt_extractions_sha_idx').on(t.userId, t.imageSha256)],
);
