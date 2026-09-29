// Web: the DEMO statement is an in-memory Blob.
import type { PickedFile } from './api';

export function demoFile(name: string, content: string): PickedFile {
  return { uri: '', name, mimeType: 'text/csv', file: new Blob([content], { type: 'text/csv' }) };
}
