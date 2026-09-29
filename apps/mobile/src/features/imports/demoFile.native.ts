// Native: the DEMO statement is written to the cache directory so it can be
// uploaded like a picked file.
import { File, Paths } from 'expo-file-system';

import type { PickedFile } from './api';

export function demoFile(name: string, content: string): PickedFile {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(content);
  return { uri: file.uri, name, mimeType: 'text/csv' };
}
