// Web: no self-test notification (notification capture is Android only).
export async function ensureNotificationPermission(): Promise<boolean> {
  return false;
}
