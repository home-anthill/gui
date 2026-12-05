import { memo } from 'react';
import { Card, Text, Tooltip } from '@mantine/core';
import { useNavigate } from 'react-router';
import {
  IconThermometer,
  IconDroplet,
  IconGauge,
  IconMountain,
  IconFlask,
  IconTestPipe,
  IconAtom,
  IconGrain,
  IconCloud,
  IconArrowAutofitHeight,
  IconEye,
  IconSun,
  IconLeaf,
  IconAdjustments,
} from '@tabler/icons-react';
import {
  Device,
  Feature,
  HomeWithDevices,
  RoomWithDevices,
} from '../../../models/device';
import { useOnline } from '../../../hooks/useOnline';
import styles from './deviceCard.module.scss';

interface DeviceCardProps {
  device: Device;
  home?: HomeWithDevices;
  room?: RoomWithDevices;
}

const sensorIcons: Record<
  string,
  React.ComponentType<{ size?: number; stroke?: number }>
> = {
  temperature: IconThermometer,
  humidity: IconDroplet,
  airpressure: IconGauge,
  altitude: IconMountain,
  co2: IconCloud,
  level: IconArrowAutofitHeight,
  ph: IconFlask,
  motion: IconEye,
  light: IconSun,
  airquality: IconLeaf,
  iaq: IconLeaf,
  voc: IconFlask,
  vocIndex: IconTestPipe,
  noxIndex: IconAtom,
  pm1: IconGrain,
  pm25: IconGrain,
  pm4: IconGrain,
  pm10: IconGrain,
  eco2: IconCloud,
};

const sensorLabels: Record<string, string> = {
  temperature: 'Temperature',
  humidity: 'Humidity',
  airpressure: 'Air pressure',
  altitude: 'Altitude',
  co2: 'CO₂',
  level: 'Water level',
  ph: 'pH',
  motion: 'Motion',
  light: 'Light',
  airquality: 'Air quality',
  iaq: 'IAQ index',
  voc: 'VOC equivalent',
  vocIndex: 'VOC index',
  noxIndex: 'NOx index',
  pm1: 'PM1',
  pm25: 'PM2.5',
  pm4: 'PM4',
  pm10: 'PM10',
  eco2: 'CO₂ equivalent',
};

function getFeatureSummary(features: Feature[]) {
  const sensors = features.filter(
    (f): f is Feature =>
      f.enable && f.type === 'sensor' && f.name !== 'online',
  );
  const hasControllers = features.some(
    (f) => f.enable && f.type === 'controller',
  );
  const hasOnline = features.some(
    (f) => f.enable && f.type === 'sensor' && f.name === 'online',
  );
  return { sensors, hasControllers, hasOnline };
}

function DeviceCard({ device, home, room }: DeviceCardProps) {
  const navigate = useNavigate();
  const { sensors, hasControllers, hasOnline } = getFeatureSummary(
    device.features,
  );
  const { online } = useOnline(device.id, { skip: !hasOnline });
  const onlineStatus = online?.status ?? 'unknown';
  const onlineLabel =
    onlineStatus.charAt(0).toUpperCase() + onlineStatus.slice(1);
  const hasFeatures = sensors.length > 0;

  function showDeviceDetails(): void {
    if (home && room) {
      navigate(`/devices/${device.id}`, {
        state: { device, home, room },
      });
      return;
    } else {
      navigate(`/devices/${device.id}`, { state: { device } });
      return;
    }
  }

  return (
    <Card
      className={styles['device-card'] ?? ''}
      padding={0}
      radius="md"
      withBorder
      onClick={showDeviceDetails}
    >
      {/* Body */}
      <div className={styles['device-card-body']}>
        <div className={styles['device-card-title-row']}>
          <Text className={styles['device-card-name'] ?? ''} fw={600} truncate>
            {device.name ? device.name : device.mac}
          </Text>
          {hasOnline && (
            <Tooltip label={onlineLabel} withArrow>
              <span
                className={`${styles['device-card-online-dot']} ${
                  styles[`device-card-online-dot-${onlineStatus}`]
                }`}
                aria-label={onlineLabel}
                role="status"
              />
            </Tooltip>
          )}
        </div>

        <div className={styles['device-card-meta-row']}>
          <Text className={styles['device-card-mac'] ?? ''}>{device.mac}</Text>
          {hasControllers && (
            <div className={styles['device-card-ctrl-badge']}>
              <IconAdjustments size={10} stroke={2.5} />
              <span>Ctrl</span>
            </div>
          )}
        </div>

        {/* Feature icons */}
        {hasFeatures && (
          <div className={styles['device-card-features']}>
            {sensors.map((feature) => {
              const IconComponent = sensorIcons[feature.name];
              const label = feature.displayName ?? sensorLabels[feature.name] ?? feature.name;
              return IconComponent ? (
                <Tooltip key={feature.uuid} label={label} withArrow>
                  <div className={styles['device-card-feat-icon']}>
                    <IconComponent size={26} stroke={1.6} />
                  </div>
                </Tooltip>
              ) : null;
            })}
          </div>
        )}
      </div>
    </Card>
  );
}

const DeviceCardMemo = memo(DeviceCard);
export { DeviceCardMemo as DeviceCard };
