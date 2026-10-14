import { deviceOnline } from '@finly/api-client';
import { useEffect } from 'react';

import { API_URL_ISSUE, IS_WEB } from '@/config';
import { probeApi, setApiStatus } from '@/lib/apiStatus';
import { log } from '@/lib/log';
import { LOG_EVENT } from '@/lib/logEvent';
import { API_STATUS, useApiStatusStore } from '@/stores/apiStatus';

const PROBE_INTERVAL_MS = 30_000;
const ONLINE_EVENT = 'online';
const OFFLINE_EVENT = 'offline';

const markOffline = (): void => setApiStatus(API_STATUS.OFFLINE);

const recheck = (): void => {
  void probeApi();
};

const useMisconfigurationReport = (): void => {
  useEffect((): void => {
    if (API_URL_ISSUE === null) return;
    log.error(LOG_EVENT.API_URL_INVALID, { issue: API_URL_ISSUE });
    setApiStatus(API_STATUS.UNAVAILABLE);
  }, []);
};

const useBrowserConnectivity = (): void => {
  useEffect((): (() => void) | undefined => {
    if (!IS_WEB || typeof window === 'undefined') return undefined;
    if (deviceOnline() === false) markOffline();
    window.addEventListener(OFFLINE_EVENT, markOffline);
    window.addEventListener(ONLINE_EVENT, recheck);
    return (): void => {
      window.removeEventListener(OFFLINE_EVENT, markOffline);
      window.removeEventListener(ONLINE_EVENT, recheck);
    };
  }, []);
};

const useRecoveryProbe = (): void => {
  const degraded = useApiStatusStore((state): boolean => state.status !== API_STATUS.OK);
  useEffect((): (() => void) | undefined => {
    if (!degraded || API_URL_ISSUE !== null) return undefined;
    const timer = setInterval(recheck, PROBE_INTERVAL_MS);
    return (): void => clearInterval(timer);
  }, [degraded]);
};

export const useApiStatusMonitor = (): void => {
  useMisconfigurationReport();
  useBrowserConnectivity();
  useRecoveryProbe();
};
