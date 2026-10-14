// The one API client instance. Feature code:
//   import { api } from '@/lib/api';
//   const bill = await api.get<Bill>(`/v1/bills/${id}`);
//   await api.post('/v1/bills', input, { idempotencyKey: true });
//   await api.post('/v1/payment-methods', input, { stepUpToken }); // see useStepUp
import { authApi, createApiClient } from '@finly/api-client';

import { API_URL } from '@/config';
import { monitoredFetch } from '@/lib/apiStatus';
import { sessionLoaded, useAuthStore } from '@/stores/auth';
import { useUiStore } from '@/stores/ui';

export const api = createApiClient({
  baseUrl: API_URL,
  // Every response and network failure updates the API status banner (offline, unreachable, unavailable).
  fetch: monitoredFetch,
  tokens: {
    get: () => useAuthStore.getState().tokens,
    set: (tokens) => useAuthStore.getState().setTokens(tokens),
    clear: () => useAuthStore.getState().clear(),
  },
  headers: () => ({ 'Accept-Language': useUiStore.getState().locale }),
  // Deep links and page reloads: wait until the saved session is restored.
  ready: () => sessionLoaded,
});

export const auth = authApi(api);

export { ApiError, NetworkError, isApiError, newIdempotencyKey } from '@finly/api-client';
