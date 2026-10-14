// The Android and iOS location reader with expo-location mocked: the
// when-in-use permission is asked on demand, one position is read, a refusal
// reads nothing, a reading that never arrives falls back to a recent known
// position after 10 s, and a failure is logged without coordinates.
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';

import { DEVICE_LOCATION_SUPPORTED, getDeviceLocation, LOCATION_RESULT } from './deviceLocation.native';

type TNativeMocks = { request: Mock; current: Mock; lastKnown: Mock; warn: Mock };

const native = vi.hoisted((): TNativeMocks => ({ request: vi.fn(), current: vi.fn(), lastKnown: vi.fn(), warn: vi.fn() }));

vi.mock(
  'expo-location',
  (): Record<string, unknown> => ({
    Accuracy: { Balanced: 3 },
    PermissionStatus: { GRANTED: 'granted', DENIED: 'denied' },
    requestForegroundPermissionsAsync: native.request,
    getCurrentPositionAsync: native.current,
    getLastKnownPositionAsync: native.lastKnown,
  }),
);
vi.mock('@/lib/log', (): Record<string, unknown> => ({ log: { warn: native.warn } }));

const NEVER = new Promise((): void => undefined);

afterEach((): void => {
  vi.useRealTimers();
});

describe('device location on Android and iOS', (): void => {
  it('asks for the when-in-use permission and reads one position', async (): Promise<void> => {
    native.request.mockResolvedValueOnce({ status: 'granted' });
    native.current.mockResolvedValueOnce({ coords: { latitude: -6.195, longitude: 106.8227, accuracy: 20 } });
    expect(DEVICE_LOCATION_SUPPORTED).toBe(true);
    expect(await getDeviceLocation()).toEqual({ status: LOCATION_RESULT.OK, coordinates: { latitude: -6.195, longitude: 106.8227 } });
    expect(native.current).toHaveBeenCalledWith({ accuracy: 3 });
  });

  it('reads nothing when the permission is refused', async (): Promise<void> => {
    native.request.mockResolvedValueOnce({ status: 'denied' });
    native.current.mockClear();
    expect(await getDeviceLocation()).toEqual({ status: LOCATION_RESULT.DENIED });
    expect(native.current).not.toHaveBeenCalled();
  });

  it('falls back to a position from the last minute when the reading takes longer than 10 seconds', async (): Promise<void> => {
    vi.useFakeTimers();
    native.request.mockResolvedValueOnce({ status: 'granted' });
    native.current.mockReturnValueOnce(NEVER);
    native.lastKnown.mockResolvedValueOnce({ coords: { latitude: -6.2, longitude: 106.8167, accuracy: 50 } });
    const pending = getDeviceLocation();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await pending).toEqual({ status: LOCATION_RESULT.OK, coordinates: { latitude: -6.2, longitude: 106.8167 } });
    expect(native.lastKnown).toHaveBeenCalledWith({ maxAge: 60_000 });
  });

  it('gives up after 10 seconds when no recent position is known either', async (): Promise<void> => {
    vi.useFakeTimers();
    native.request.mockResolvedValueOnce({ status: 'granted' });
    native.current.mockReturnValueOnce(NEVER);
    native.lastKnown.mockResolvedValueOnce(null);
    const pending = getDeviceLocation();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await pending).toEqual({ status: LOCATION_RESULT.UNAVAILABLE });
  });

  it('reports an unavailable position and logs only the error kind', async (): Promise<void> => {
    native.request.mockResolvedValueOnce({ status: 'granted' });
    native.current.mockRejectedValueOnce(new Error('Location services are disabled'));
    expect(await getDeviceLocation()).toEqual({ status: LOCATION_RESULT.UNAVAILABLE });
    expect(native.warn).toHaveBeenCalledWith('device_location_failed', expect.objectContaining({ errorName: 'Error' }));
    expect(JSON.stringify(native.warn.mock.calls)).not.toContain('disabled');
  });
});
