import { isAbortError, isUnavailableStatus, networkFailureKind } from '@finly/api-client';
import type { Query } from '@tanstack/react-query';

import { API_URL, API_URL_ISSUE } from '@/config';
import { API_STATUS, useApiStatusStore, type TApiStatus } from '@/stores/apiStatus';

import { log } from './log';
import { LOG_EVENT } from './logEvent';
import { errorFields } from './logRecord';
import { queryClient } from './queryClient';

const HEALTH_PATH = '/health';
const PROBE_HEADERS = { Accept: 'application/json' } as const;
const CONFIGURATION_ERROR = 'ConfigurationError';
const QUERY_ERROR = 'error';

const statusOfResponse = (status: number): TApiStatus => (isUnavailableStatus(status) ? API_STATUS.UNAVAILABLE : API_STATUS.OK);

const isFailedQuery = (query: Query): boolean => query.state.status === QUERY_ERROR;

const configurationError = (): Error => Object.assign(new Error(API_URL_ISSUE ?? CONFIGURATION_ERROR), { name: CONFIGURATION_ERROR });

export const setApiStatus = (next: TApiStatus): void => {
  const previous = useApiStatusStore.getState().status;
  if (previous === next) return;
  useApiStatusStore.setState({ status: next });
  if (next !== API_STATUS.OK) {
    log.warn(LOG_EVENT.API_STATUS_CHANGED, { from: previous, to: next });
    return;
  }
  log.info(LOG_EVENT.API_STATUS_CHANGED, { from: previous, to: next });
  void queryClient.refetchQueries({ type: 'active', predicate: isFailedQuery });
};

export const monitoredFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  if (API_URL_ISSUE !== null) {
    setApiStatus(API_STATUS.UNAVAILABLE);
    throw configurationError();
  }
  try {
    const response = await fetch(input, init);
    setApiStatus(statusOfResponse(response.status));
    return response;
  } catch (error) {
    if (!isAbortError(error)) setApiStatus(networkFailureKind());
    throw error;
  }
};

export const probeApi = async (): Promise<void> => {
  if (API_URL_ISSUE !== null || useApiStatusStore.getState().checking) return;
  useApiStatusStore.setState({ checking: true });
  try {
    const response = await fetch(`${API_URL}${HEALTH_PATH}`, { headers: PROBE_HEADERS });
    setApiStatus(response.ok ? API_STATUS.OK : API_STATUS.UNAVAILABLE);
  } catch (error) {
    log.debug(LOG_EVENT.API_PROBE_FAILED, errorFields(error));
    setApiStatus(networkFailureKind());
  } finally {
    useApiStatusStore.setState({ checking: false });
  }
};
