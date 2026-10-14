export const LOG_EVENT = {
  API_PROBE_FAILED: 'api_probe_failed',
  API_STATUS_CHANGED: 'api_status_changed',
  API_URL_INVALID: 'api_url_invalid',
  APP_CRASHED: 'app_crashed',
  APP_START_FAILED: 'app_start_failed',
  DEVICE_LOCATION_FAILED: 'device_location_failed',
  REGISTRY_ENTRY_FAILED: 'registry_entry_failed',
  SESSION_REFRESH_FAILED: 'session_refresh_failed',
  SIGN_OUT_REQUEST_FAILED: 'sign_out_request_failed',
  SOCKET_CONNECT_FAILED: 'socket_connect_failed',
  SPLASH_SCREEN_FAILED: 'splash_screen_failed',
  STORAGE_READ_FAILED: 'storage_read_failed',
  STORAGE_UNAVAILABLE: 'storage_unavailable',
  STORAGE_WRITE_FAILED: 'storage_write_failed',
} as const;

export type TLogEvent = (typeof LOG_EVENT)[keyof typeof LOG_EVENT];
