import { Device } from '../models/device';
import { DeviceWithValuesResponse, SetValueRequest } from '../models/value';
import {
  useGetValuesQuery,
  useLazyGetValuesQuery,
  useSetValuesMutation,
} from '../services/values';
import { useCallback, useMemo } from 'react';
import { useGetNotificationPreferencesQuery } from '../services/devices';
import { skipToken } from '@reduxjs/toolkit/query/react';

export function useValues(
  device: Device | undefined,
  { skip }: { skip?: boolean } = {},
) {
  const {
    data: deviceWithValues = {} as DeviceWithValuesResponse,
    isLoading: deviceWithValuesLoading,
    error: deviceWithValuesError,
  } = useGetValuesQuery(device ?? skipToken, { skip: skip ?? false });

  const [
    trigger,
    {
      data: lazyDeviceWithValues = {} as DeviceWithValuesResponse,
      isLoading: lazyDeviceWithValuesLoading,
      error: lazyDeviceWithValuesError,
    },
  ] = useLazyGetValuesQuery();

  const [setValuesMutation, { isLoading: setValuesLoading }] =
    useSetValuesMutation();

  const preferences = useGetNotificationPreferencesQuery(device?.id ?? skipToken, {
    skip: skip ?? false,
  });
  const withPreferences = useMemo(() => ({
    ...deviceWithValues,
    features: preferences.data ? (deviceWithValues.features ?? []).map(feature => ({
      ...feature,
      notificationSilenced: preferences.data?.find(item => item.featureUuid === feature.featureUuid)?.notificationSilenced ?? false,
    })) : [],
  }), [deviceWithValues, preferences.data]);
  const loading = deviceWithValuesLoading || preferences.isFetching || setValuesLoading;

  const setValues = useCallback(
    (deviceId: string, setValuesRequest: SetValueRequest[]) =>
      setValuesMutation({ deviceId, setValuesRequest }),
    [setValuesMutation],
  );

  return {
    deviceWithValues: withPreferences,

    trigger,
    lazyDeviceWithValues,
    lazyDeviceWithValuesLoading,
    lazyDeviceWithValuesError,

    loading,
    isSending: setValuesLoading,
    deviceWithValuesError: deviceWithValuesError ?? preferences.error,
    setValues,
  };
}
