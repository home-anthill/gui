import { useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useNavigate, useParams } from 'react-router';
import {
  Title,
  Text,
  Paper,
  Button,
  Select,
  Loader,
  Alert,
  Modal,
  ActionIcon,
  Tooltip,
  TextInput,
  Divider,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  IconAlertCircle,
  IconArrowLeft,
  IconDevices,
  IconSettings,
  IconTrash,
} from '@tabler/icons-react';
import { toast } from 'sonner';

import { getPrettyDateFromDateString } from '../../utils/dateUtils';
import { logError } from '../../utils/logger';

import { Device, HomeWithDevices, RoomWithDevices } from '../../models/device';
import { useValues } from '../../hooks/useValues';
import { useHomes } from '../../hooks/useHomes';
import { useDevices } from '../../hooks/useDevices';
import { Sensor } from './features/sensor';
import { Online } from './features/online';
import { ControllerFeature } from './features/controller';

import styles from './devicedetail.module.scss';

// ─── Page ─────────────────────────────────────────────────────────────────────

export function DeviceDetail() {
  const { state } = useLocation();
  const routeParams = useParams();
  const stateDevice: Device | undefined = state?.device;
  const stateHome: HomeWithDevices | undefined = state?.home;
  const stateRoom: RoomWithDevices | undefined = state?.room;
  const deviceId = stateDevice?.id ?? routeParams.id;
  const navigate = useNavigate();

  const { homes } = useHomes();

  const {
    homeDevices,
    loading: devicesLoading,
    assignDeviceHomeRoom,
    deleteDevice,
  } = useDevices();

  const { device, home, room } = (() => {
    const unassignedDevice = homeDevices.unassignedDevices.find(
      (candidate) => candidate.id === deviceId,
    );
    if (unassignedDevice) {
      return {
        device: unassignedDevice,
        home: undefined,
        room: undefined,
      };
    }

    for (const candidateHome of homeDevices.homeDevices) {
      for (const candidateRoom of candidateHome.rooms) {
        const candidateDevice = candidateRoom.devices.find(
          (candidate) => candidate.id === deviceId,
        );
        if (candidateDevice) {
          return {
            device: candidateDevice,
            home: candidateHome,
            room: candidateRoom,
          };
        }
      }
    }

    return {
      device: stateDevice,
      home: stateHome,
      room: stateRoom,
    };
  })();

  const {
    deviceWithValues,
    loading: valuesLoading,
    deviceWithValuesError,
    setValues,
    isSending,
  } = useValues(device, { skip: !device });

  const [localOverrides, setLocalOverrides] = useState<Record<string, number>>(
    {},
  );
  const { sensorFeatures, onlineFeatures, controllerFeatures } = useMemo(() => {
    const all = (deviceWithValues?.features ?? []).map((f) => ({
      ...f,
      value: localOverrides[f.featureUuid] ?? f.value,
    }));
    return {
      sensorFeatures: all.filter(
        (f) => f.enable && f.type === 'sensor' && f.name !== 'online',
      ),
      onlineFeatures: all.filter(
        (f) => f.enable && f.type === 'sensor' && f.name === 'online',
      ),
      controllerFeatures: all.filter(
        (f) => f.enable && f.type === 'controller',
      ),
    };
  }, [deviceWithValues, localOverrides]);

  const [settingsOpened, settingsHandlers] = useDisclosure(false);
  const [deleteOpened, deleteHandlers] = useDisclosure(false);
  const [deviceName, setDeviceName] = useState('');
  const [selectedHome, setSelectedHome] = useState<string | null>(null);
  const [selectedRoom, setSelectedRoom] = useState<string | null>(null);

  const homeOptions = useMemo(
    () => homes.map((h) => ({ value: h.id, label: h.name })),
    [homes],
  );

  const roomOptions = useMemo(
    () =>
      homes
        .find((h) => h.id === selectedHome)
        ?.rooms.map((r) => ({ value: r.id, label: r.name })) ?? [],
    [homes, selectedHome],
  );

  if (devicesLoading || valuesLoading) {
    return (
      <div className="page-loading">
        <Loader color="orange" size="lg" />
      </div>
    );
  }

  if (deviceWithValuesError || !device) {
    return (
      <div className={styles['device-detail']}>
        <Alert
          icon={<IconAlertCircle size={18} />}
          color="red"
          title={device ? 'Cannot load device details' : 'Device not found'}
          mb="md"
        >
          {device
            ? 'Device values or notification preferences could not be loaded. Please try again.'
            : 'The requested device does not exist or is not reachable.'}
        </Alert>
        <Button onClick={() => navigate('/')}>
          Back to Devices
        </Button>
      </div>
    );
  }

  const handleControlChange = (featureUuid: string, value: number) => {
    setLocalOverrides((prev) => ({ ...prev, [featureUuid]: value }));
  };

  const handleSendControls = async () => {
    try {
      const command = await setValues(device.id, controllerFeatures).unwrap();
      if (command.status === 'confirmed') {
        setLocalOverrides({});
        toast.success(command.message);
      } else {
        toast.error(command.message);
      }
    } catch (err) {
      const response = err as { data?: { message?: string }; error?: string };
      toast.error(response.data?.message ?? response.error ?? 'Cannot send commands');
      logError('Cannot send commands', err);
    }
  };

  const handleOpenSettings = () => {
    setDeviceName(device.name || device.mac);
    setSelectedHome(home?.id ?? null);
    setSelectedRoom(room?.id ?? null);
    settingsHandlers.open();
  };

  const handleSaveSettings = async () => {
    if (deviceName.trim() === '') {
      toast.error('Name cannot be empty');
      return;
    }
    if (!device || !selectedHome || !selectedRoom) {
      toast.error('Cannot assign device');
      return;
    }
    try {
      await assignDeviceHomeRoom(
        device.id,
        deviceName.trim(),
        selectedHome,
        selectedRoom,
      );
      toast.success('Settings saved');
      settingsHandlers.close();
      navigate('/');
    } catch (err) {
      logError('Cannot save settings', err);
    }
  };

  const handleDeleteDevice = async () => {
    try {
      await deleteDevice(device.id);
      toast.success('Device deleted');
      navigate('/');
    } catch (err) {
      logError('Cannot delete device', err);
    }
  };

  return (
    <div className={styles['device-detail']}>
      <Button
        leftSection={<IconArrowLeft size={18} />}
        variant="subtle"
        color="gray"
        onClick={() => navigate('/')}
        mb="lg"
      >
        Back to Devices
      </Button>

      {/* Header */}
      <Paper
        className={styles['device-header'] ?? ''}
        radius="md"
        withBorder
        mb="xl"
      >
        <div className={styles['device-header-inner']}>
          <div className={styles['device-header-icon']}>
            <IconDevices size={48} stroke={1.5} />
          </div>
          <div className={styles['device-header-info']}>
            <div className={styles['device-header-title']}>
              <Title order={1} size="h2">
                {device.name ?? device.mac}
              </Title>
            </div>
          </div>
          <Tooltip label="Settings">
            <ActionIcon
              variant="light"
              color="rgba(37, 38, 43, 1)"
              size="lg"
              onClick={handleOpenSettings}
              className={styles['device-settings']}
              aria-label="Device settings"
            >
              <IconSettings size={20} stroke={1.5} color="white" />
            </ActionIcon>
          </Tooltip>
        </div>

        <Divider
          style={{ width: '100%', marginTop: '1rem', marginBottom: '1rem' }}
        />

        <div className={styles['device-header-details']}>
          <div>
            <Text c="dimmed" size="sm">
              <span className={styles['detail-label']}>Model</span>
            </Text>
            <Text c="dimmed" size="sm">
              <span>{device.model}</span>
            </Text>
          </div>
          <div>
            <Text c="dimmed" size="sm">
              <span className={styles['detail-label']}>MAC address</span>
            </Text>
            <Text c="dimmed" size="sm">
              <span>{device.mac}</span>
            </Text>
          </div>
          {room && (
            <div>
              <Text c="dimmed" size="sm">
                <span className={styles['detail-label']}>Location</span>
              </Text>
              <Text c="dimmed" size="sm">
                <span>
                  {home?.name} - {room.name}
                </span>
              </Text>
            </div>
          )}
        </div>

        <Divider
          style={{ width: '100%', marginTop: '1rem', marginBottom: '1rem' }}
        />

        <div className={styles['device-header-details']}>
          {[
            { label: 'LAN IP', address: device.lanIp, updatedAt: device.lanIpUpdatedAt },
            { label: 'Public IP', address: device.publicIp, updatedAt: device.publicIpUpdatedAt },
          ].map(({ label, address, updatedAt }) => (
            <div key={label}>
              <Text size="sm" className={styles['detail-label']}>{label}</Text>
              <Text size="sm" c="dimmed">{address || 'unknown'}</Text>
              {address && updatedAt && Number.isFinite(Date.parse(updatedAt)) && (
                <Text size="xs" c="dimmed">
                  Updated <time dateTime={updatedAt}>{getPrettyDateFromDateString(updatedAt)}</time>
                </Text>
              )}
            </div>
          ))}
        </div>
      </Paper>

      <Sensor deviceId={device.id} features={sensorFeatures} />
      <ControllerFeature
        features={controllerFeatures}
        onChangeValue={handleControlChange}
        onSend={handleSendControls}
        isSending={isSending}
      />
      <Online deviceId={device.id} features={onlineFeatures} />

      <Divider style={{ width: '100%', marginTop: '2rem' }} />

      <section className={styles['delete-section']}>
        <Button
          className={styles['delete-button'] ?? ''}
          leftSection={<IconTrash size={18} stroke={1.5} />}
          onClick={deleteHandlers.open}
          color="red"
          loading={isSending}
          aria-label="Delete device"
        >
          Delete device
        </Button>
      </section>

      {/* Settings Modal */}
      <Modal
        opened={settingsOpened}
        onClose={settingsHandlers.close}
        title="Device Settings"
        centered
      >
        <div className="modal-form">
          <TextInput
            label="Device Name"
            placeholder="Enter device name"
            value={deviceName}
            onChange={(e) => setDeviceName(e.currentTarget.value)}
            required
          />

          <Select
            label="Home"
            placeholder="Select a home"
            data={homeOptions}
            value={selectedHome}
            onChange={(value) => {
              setSelectedHome(value);
              setSelectedRoom(null);
            }}
            clearable
            required
          />

          {selectedHome && (
            <Select
              label="Room"
              placeholder="Select a room"
              data={roomOptions}
              value={selectedRoom}
              onChange={setSelectedRoom}
              clearable
              required
            />
          )}

          <div className="modal-actions">
            <Button
              variant="light"
              color="gray"
              onClick={settingsHandlers.close}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveSettings}
              color="orange"
              disabled={!deviceName.trim() || !selectedHome || !selectedRoom}
            >
              Save
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        opened={deleteOpened}
        onClose={deleteHandlers.close}
        title="Confirm Deletion"
        centered
      >
        <Text size="sm" mb="xl">
          Are you sure you want to delete the device{' '}
          <strong>{device.name}</strong>? This action cannot be undone.
          <br />
          <br />
          <strong>Important:</strong> Make sure to power off the device first to
          prevent it from automatically re-registering as an unassigned device.
        </Text>
        <div
          style={{
            display: 'flex',
            gap: '0.75rem',
            justifyContent: 'flex-end',
          }}
        >
          <Button variant="light" color="gray" onClick={deleteHandlers.close}>
            Cancel
          </Button>
          <Button onClick={handleDeleteDevice} color="red">
            Delete
          </Button>
        </div>
      </Modal>
    </div>
  );
}

export default DeviceDetail;
