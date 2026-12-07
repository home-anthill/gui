import { commonApi } from './common';
import {
  FeatureValue,
  DeviceWithValuesResponse,
  Value,
  SetValueRequest,
  SetValueResponse,
} from '../models/value';
import { Device, Feature } from '../models/device';

export const valuesApi = commonApi.injectEndpoints({
  endpoints: (builder) => ({
    getValues: builder.query<DeviceWithValuesResponse, Device>({
      query(device: Device) {
        return {
          url: `devices/${device.id}/values`,
        };
      },
      transformResponse: (response: Value[], _meta, arg: Device) => {
        const deviceWithValue: DeviceWithValuesResponse = {
          ...arg,
          features: [],
        };
        const deviceFeatures = arg.features
          .filter((feature: Feature) => feature)
          // order by 'order'
          .sort(
            (a: { order: number }, b: { order: number }) => a.order - b.order
          )
          .map((feature: Feature): FeatureValue => {
            const value: Value | undefined = response.find(
              (v: Value) => v && v.featureUuid === feature.uuid
            );
            if (!value) {
              return {
                featureUuid: feature.uuid,
                name: feature.name,
                displayName: feature.displayName,
                type: feature.type,
                unit: feature.unit,
                order: feature.order,
                enable: feature.enable,
                spec: feature.spec,
                value: 0,
                createdAt: 0,
                modifiedAt: 0,
              };
            }
            return {
              featureUuid: value.featureUuid,
              name: feature.name,
              displayName: feature.displayName,
              type: value.type,
              unit: feature.unit,
              order: feature.order,
              enable: feature.enable,
              value: value.value,
              spec: feature.spec,
              createdAt: value.createdAt,
              modifiedAt: value.modifiedAt,
            };
          });
        // order first all sensors and next controllers
        deviceWithValue.features = [
          ...deviceFeatures.filter((f: FeatureValue) => f.type === 'sensor'),
          ...deviceFeatures.filter(
            (f: FeatureValue) => f.type === 'controller'
          ),
        ];
        return deviceWithValue;
      },
      providesTags: (_result, _error, arg) => [{ type: 'Values' as const, id: arg.id }],
    }),
    setValues: builder.mutation<
      SetValueResponse,
      { deviceId: string; setValuesRequest: SetValueRequest[] }
    >({
      async queryFn({ deviceId, setValuesRequest }, api, _extra, request) {
        const submission = await request({
          url: `devices/${deviceId}/values`,
          method: 'POST',
          body: setValuesRequest,
        });
        if (submission.error) return { error: submission.error };
        let command = submission.data as SetValueResponse;
        const deadline = performance.now() + 65_000;
        while (command.status === 'pending' && !api.signal.aborted && performance.now() < deadline) {
          await new Promise<void>((resolve) => setTimeout(resolve, 750));
          if (api.signal.aborted) break;
          const response = await request(`devices/${deviceId}/commands/${command.commandId}`);
          if (response.error) return { error: response.error };
          command = response.data as SetValueResponse;
        }
        if (command.status === 'pending') {
          return {
            error: {
              status: 'CUSTOM_ERROR',
              error: 'No confirmation received'
            }
          };
        }
        return { data: command };
      },
      invalidatesTags: (result, _error, arg) =>
        result?.status === 'confirmed' ? [{ type: 'Values', id: arg.deviceId }] : [],

    }),
  }),
});

// Export hooks for usage in functional components, which are
// auto-generated based on the defined endpoints
export const {
  useGetValuesQuery,
  useLazyGetValuesQuery,
  useSetValuesMutation,
} = valuesApi;
