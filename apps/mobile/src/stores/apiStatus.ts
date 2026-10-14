import { FAILURE_KIND } from '@finly/api-client';
import { create } from 'zustand';

export const API_STATUS = {
  OK: 'ok',
  OFFLINE: FAILURE_KIND.OFFLINE,
  UNREACHABLE: FAILURE_KIND.UNREACHABLE,
  NETWORK: FAILURE_KIND.NETWORK,
  UNAVAILABLE: FAILURE_KIND.UNAVAILABLE,
} as const;

export type TApiStatus = (typeof API_STATUS)[keyof typeof API_STATUS];

export type TDegradedApiStatus = Exclude<TApiStatus, typeof API_STATUS.OK>;

type TApiStatusState = {
  status: TApiStatus;
  checking: boolean;
};

export const useApiStatusStore = create<TApiStatusState>()((): TApiStatusState => ({ status: API_STATUS.OK, checking: false }));
