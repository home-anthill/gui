import { describe, it, expect } from 'vitest';
import { http, HttpResponse } from 'msw';
import { act, waitFor } from '@testing-library/react';
import { useFeatureNotification } from './useFeatureNotification';

import { renderHookWithStore } from '../test-store';
import { useValues } from './useValues';
import { mockDevice } from '../test-fixtures';
import { server } from '../mocks/server';

describe('useValues (MSW)', () => {
  it('refreshes the Redis preference after a failed write with an uncertain outcome', async () => {
    let silenced = true;
    let reads = 0;
    server.use(
      http.get('/api/devices/:deviceId/notification-preferences', () => {
        reads++;
        return HttpResponse.json([{featureUuid: 'f1', notificationSilenced: silenced}]);
      }),
      http.put('/api/devices/:deviceId/features/:featureUuid/notifications', () => {
        silenced = false;
        return new HttpResponse(null, {status: 503});
      }),
    );
    const {result} = renderHookWithStore(() => ({values: useValues(mockDevice), notifications: useFeatureNotification()}));
    await waitFor(() => expect(result.current.values.deviceWithValues.features[0]?.notificationSilenced).toBe(true));
    await act(async () => { await result.current.notifications.updateFeatureNotification(mockDevice.id, 'f1', false); });
    await waitFor(() => expect(result.current.values.deviceWithValues.features[0]?.notificationSilenced).toBe(false));
    expect(reads).toBeGreaterThan(1);
  });
  it('loads silence preferences from the dedicated API', async () => {
    server.use(http.get('/api/devices/:deviceId/notification-preferences', () => HttpResponse.json([
      {featureUuid: 'f1', notificationSilenced: true},
    ])));
    const {result} = renderHookWithStore(() => useValues(mockDevice));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.deviceWithValues.features[0]?.notificationSilenced).toBe(true);
  });
  it('reports preference read failures instead of treating them as enabled', async () => {
    server.use(http.get('/api/devices/:deviceId/notification-preferences', () => new HttpResponse(null,{status:503})));
    const {result} = renderHookWithStore(() => useValues(mockDevice));
    await waitFor(() => expect(result.current.deviceWithValuesError).toBeTruthy());
  });
  it('keeps the registered display name alongside the canonical name in device values', async () => {
    const device = {
      ...mockDevice,
      features: mockDevice.features.map((feature) => ({ ...feature, displayName: 'RoomTemperature' })),
    };
    const { result } = renderHookWithStore(() => useValues(device));
    await waitFor(() => expect(result.current.loading).toBe(false));

    const features = result.current.deviceWithValues.features;
    expect(features).toHaveLength(1);
    // The feature uuid comes from the device features list
    expect(features[0]?.featureUuid).toBe('f1');
    expect(features[0]?.name).toBe('temperature');
    expect(features[0]?.displayName).toBe('RoomTemperature');
    expect(features[0]?.value).toBe(22.5);
    expect(features[0]?.type).toBe('sensor');
  });

  it('returns an empty features array when the device has no features', async () => {
    const deviceNoFeatures = { ...mockDevice, features: [] };
    const { result } = renderHookWithStore(() => useValues(deviceNoFeatures));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.deviceWithValues.features).toHaveLength(0);
  });

  it('calls POST /api/devices/:id/values via setValues mutation', async () => {
    const { result } = renderHookWithStore(() => useValues(mockDevice));
    await waitFor(() => expect(result.current.loading).toBe(false));

    const response = await result.current.setValues('d1', [
      { featureUuid: 'f1', type: 'sensor', name: 'temperature', value: 25 },
    ]);
    expect((response as { data?: { message: string } }).data?.message).toBe(
      'ok',
    );
  });
  it.each([0, 1, 2, 3, 4, 5])('maps temperatureStatus code %s through ordinary values', async (value) => {
    const device = {
      ...mockDevice,
      features: mockDevice.features.map((feature) => ({
        ...feature,
        name: 'temperatureStatus',
        unit: '-',
      })),
    };
    server.use(http.get('/api/devices/:deviceId/values', () => HttpResponse.json([
      { featureUuid: 'f1', type: 'sensor', name: 'temperatureStatus', value,
        createdAt: 1000, modifiedAt: 2000 },
    ])));
    const { result } = renderHookWithStore(() => useValues(device));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.deviceWithValues.features[0]?.name).toBe('temperatureStatus');
    expect(result.current.deviceWithValues.features[0]?.value).toBe(value);
  });
});
