// Config plugin for Finly notification capture (Android only). Adds the
// NotificationListenerService to the app manifest, protected by
// BIND_NOTIFICATION_LISTENER_SERVICE so only the system can bind it, and the
// POST_NOTIFICATIONS permission used by the self-test notification.
// Idempotent: running prebuild twice declares the service once.
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const SERVICE = 'id.finly.capture.CaptureListenerService';

function withNotificationCapture(config, props = {}) {
  const label = props.label ?? 'Finly: pencatatan otomatis';
  config = AndroidConfig.Permissions.withPermissions(config, ['android.permission.POST_NOTIFICATIONS']);
  return withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    app.service = (app.service ?? []).filter((s) => s.$['android:name'] !== SERVICE);
    app.service.push({
      $: {
        'android:name': SERVICE,
        'android:label': label,
        'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
        'android:exported': 'true',
      },
      'intent-filter': [{ action: [{ $: { 'android:name': 'android.service.notification.NotificationListenerService' } }] }],
      'meta-data': [
        // Bank and e-wallet alerts are alerting or silent notifications (API 31+ filter types).
        { $: { 'android:name': 'android.service.notification.default_filter_types', 'android:value': 'alerting|silent' } },
      ],
    });
    return cfg;
  });
}

module.exports = withNotificationCapture;
