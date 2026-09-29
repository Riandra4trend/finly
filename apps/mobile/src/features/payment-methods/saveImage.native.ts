// Native: download the (unmodified) QRIS image to the cache and open the share
// sheet, where the user can save it to Photos or send it to an e-wallet app.
// Verification deferred: needs an Android or iOS build (see docs/MVP-app.md).
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export async function saveImage(url: string, fileName: string): Promise<void> {
  const target = new File(Paths.cache, `${Date.now()}-${fileName}`);
  const file = await File.downloadFileAsync(url, target);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'image/*' });
}
