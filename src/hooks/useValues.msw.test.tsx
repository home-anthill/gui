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
  it('maps same-name sensor values to their feature UUIDs and labels', async () => {
    const device = {
      ...mockDevice,
      features: mockDevice.features.flatMap((feature) => [
        { ...feature, displayName: 'RoomTemperature' },
        { ...feature, uuid: 'f2', order: feature.order + 1, displayName: 'OutdoorTemperature' },
      ]),
    };
    server.use(http.get('/api/devices/:deviceId/values', () => HttpResponse.json([
      { featureUuid: 'f2', type: 'sensor', value: 12, createdAt: 1000, modifiedAt: 2000 },
      { featureUuid: 'f1', type: 'sensor', value: 22.5, createdAt: 1000, modifiedAt: 2000 },
    ])));

    const { result } = renderHookWithStore(() => useValues(device));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.deviceWithValues.features).toMatchObject([
      { featureUuid: 'f1', name: 'temperature', displayName: 'RoomTemperature', value: 22.5 },
      { featureUuid: 'f2', name: 'temperature', displayName: 'OutdoorTemperature', value: 12 },
    ]);
  });

  it('returns an empty features array when the device has no features', async () => {
    const deviceNoFeatures = { ...mockDevice, features: [] };
    const { result } = renderHookWithStore(() => useValues(deviceNoFeatures));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.deviceWithValues.features).toHaveLength(0);
  });

  it('keeps sending active until a controller command is confirmed', async () => {
    const command = { commandId: 'command-1', expiresAt: Date.now() + 15_000, message: '', appliedValues: [] };
    server.use(
      http.post('/api/devices/d1/values', () =>
        HttpResponse.json({ ...command, status: 'pending' }, { status: 202 }),
      ),
      http.get('/api/devices/d1/commands/command-1', () =>
        HttpResponse.json({ ...command, status: 'confirmed', message: 'IR frame sent' }),
      ),
    );
    const { result } = renderHookWithStore(() => useValues(mockDevice));
    await waitFor(() => expect(result.current.loading).toBe(false));

    const response = result.current.setValues('d1', [
      { featureUuid: 'f1', type: 'controller', name: 'on', value: 1 },
    ]);
    await waitFor(() => expect(result.current.isSending).toBe(true));
    await expect(response.unwrap()).resolves.toMatchObject({ status: 'confirmed', message: 'IR frame sent' });
    await waitFor(() => expect(result.current.isSending).toBe(false));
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
