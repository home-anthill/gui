import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, waitFor } from '../../test-utils';
import { getPrettyDateFromDateString } from '../../utils/dateUtils';
import DeviceDetail from './devicedetails';
import { useHomes } from '../../hooks/useHomes';
import { useDevices } from '../../hooks/useDevices';
import { useValues } from '../../hooks/useValues';
import { useOnline } from '../../hooks/useOnline';
import { useFeatureNotification } from '../../hooks/useFeatureNotification';
import { toast } from 'sonner';
import * as ReactRouter from 'react-router';
import {
  mockDevice,
  mockHome,
  mockHomeWithDevices,
  mockRoomWithDevices,
  mockDeviceWithValues,
  makeFeatureValue,
  mockOnlineNow,
} from '../../test-fixtures';

vi.mock('../../hooks/useHomes');
vi.mock('../../hooks/useDevices');
vi.mock('../../hooks/useValues');
vi.mock('../../hooks/useOnline');
vi.mock('../../hooks/useFeatureNotification');
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));
vi.mock('react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router')>();
  return { ...actual, useNavigate: vi.fn() };
});

// ─── Mock base state ──────────────────────────────────────────────────────────

const mockNavigate = vi.fn();

const baseHomes = {
  homes: [],
  loading: false,
  homesLoading: false,
  homesError: undefined,
  trigger: vi.fn(),
  lazyHomes: [],
  lazyHomesLoading: false,
  lazyHomesError: undefined,
  deleteHome: vi.fn(),
  addHome: vi.fn(),
  updateHome: vi.fn(),
};

const baseDevices = {
  homeDevices: { unassignedDevices: [], homeDevices: [] },
  loading: false,
  error: undefined,
  assignDeviceHomeRoom: vi.fn(),
  deleteDevice: vi.fn(),
};

const baseValues = {
  deviceWithValues: mockDeviceWithValues,
  loading: false,
  isSending: false,
  deviceWithValuesError: undefined,
  setValues: vi.fn(),
  trigger: vi.fn(),
  lazyDeviceWithValues: mockDeviceWithValues,
  lazyDeviceWithValuesLoading: false,
  lazyDeviceWithValuesError: undefined,
};

const baseOnline = {
  online: mockOnlineNow,
  loading: false,
  onlineError: undefined,
};

const baseFeatureNotification = {
  updateFeatureNotification: vi.fn(),
  updating: false,
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function renderWithDevice(device = mockDevice) {
  return render(<DeviceDetail />, {
    routerProps: {
      initialEntries: [
        {
          pathname: '/devices/d1',
          state: { device, home: mockHomeWithDevices, room: mockRoomWithDevices },
        },
      ],
    },
  });
}

function renderWithoutDevice() {
  return render(<DeviceDetail />, {
    routerProps: { initialEntries: [{ pathname: '/devices/d1', state: null }] },
  });
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('DeviceDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(ReactRouter.useNavigate).mockReturnValue(mockNavigate);
    vi.mocked(useHomes).mockReturnValue(baseHomes);
    vi.mocked(useDevices).mockReturnValue(baseDevices);
    vi.mocked(useValues).mockReturnValue(baseValues);
    vi.mocked(useOnline).mockReturnValue(baseOnline);
    vi.mocked(useFeatureNotification).mockReturnValue(baseFeatureNotification);
  });

  it('shows a loader while values are loading', () => {
    vi.mocked(useValues).mockReturnValue({ ...baseValues, loading: true });
    renderWithDevice();
    expect(document.querySelector('[data-mantine-loader]') ?? document.querySelector('.mantine-Loader-root')).toBeInTheDocument();
  });

  it('shows the "Device not found" alert when there is no device in state', () => {
    renderWithoutDevice();
    expect(screen.getByText(/device not found/i)).toBeInTheDocument();
  });

  it('shows a Back to Devices button on the error screen', () => {
    renderWithoutDevice();
    expect(screen.getByRole('button', { name: /back to devices/i })).toBeInTheDocument();
  });

  it('shows a details error when notification preferences cannot be read', () => {
    vi.mocked(useValues).mockReturnValue({ ...baseValues, deviceWithValuesError: {status: 503, data: {}} });
    renderWithDevice();
    expect(screen.getByText('Cannot load device details')).toBeInTheDocument();
    expect(screen.getByText(/notification preferences could not be loaded/i)).toBeInTheDocument();
  });

  it('renders the device MAC as the title when device has no name', () => {
    renderWithDevice();
    // mockDevice has no name → falls back to MAC
    expect(screen.getAllByText('AA:BB:CC:DD:EE:FF').length).toBeGreaterThan(0);
  });

  it('renders the device model in the details panel', () => {
    renderWithDevice();
    expect(screen.getByText('Sensor-X')).toBeInTheDocument();
  });

  it('shows a separate confirmation date for each address', () => {
    const lanIpUpdatedAt = '2026-12-01T10:00:00Z';
    const publicIpUpdatedAt = '2026-12-02T11:00:00Z';
    renderWithDevice({
      ...mockDevice,
      lanIp: '192.168.1.5',
      lanIpUpdatedAt,
      publicIp: '203.0.113.5',
      publicIpUpdatedAt,
    });

    expect(screen.getByText('192.168.1.5')).toBeInTheDocument();
    expect(screen.getByText('203.0.113.5')).toBeInTheDocument();
    expect(screen.getByText(getPrettyDateFromDateString(lanIpUpdatedAt))).toHaveAttribute('datetime', lanIpUpdatedAt);
    expect(screen.getByText(getPrettyDateFromDateString(publicIpUpdatedAt))).toHaveAttribute('datetime', publicIpUpdatedAt);
  });

  it('shows unknown separately for each missing address', () => {
    renderWithDevice();
    expect(screen.getAllByText('unknown')).toHaveLength(2);
    expect(screen.queryByText(/^Updated$/, { selector: 'p:has(time)' })).not.toBeInTheDocument();
  });

  it('does not request online status for devices without an online sensor', () => {
    renderWithDevice();
    expect(useOnline).toHaveBeenCalledWith('d1', { skip: true });
  });

  it('renders the room and home as a location', () => {
    renderWithDevice();
    expect(screen.getByText(/living room/i)).toBeInTheDocument();
    expect(screen.getByText(/my home/i)).toBeInTheDocument();
  });

  it('renders the Back to Devices button', () => {
    renderWithDevice();
    expect(screen.getByRole('button', { name: /back to devices/i })).toBeInTheDocument();
  });

  it('navigates to "/" when Back to Devices is clicked', async () => {
    renderWithDevice();
    await userEvent.click(screen.getByRole('button', { name: /back to devices/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it('opens the settings modal when the settings icon is clicked', async () => {
    renderWithDevice();
    await userEvent.click(screen.getByLabelText('Device settings'));
    expect(await screen.findByText('Device Settings')).toBeInTheDocument();
  });

  it('closes the settings modal when Cancel is clicked', async () => {
    renderWithDevice();
    await userEvent.click(screen.getByLabelText('Device settings'));
    await screen.findByText('Device Settings');
    await userEvent.click(screen.getByRole('button', { name: /cancel/i }));
    await waitFor(() => {
      expect(screen.queryByText('Device Settings')).not.toBeInTheDocument();
    });
  });

  it('opens the delete confirmation modal when the delete icon is clicked', async () => {
    renderWithDevice();
    await userEvent.click(screen.getByLabelText('Delete device'));
    expect(await screen.findByText('Confirm Deletion')).toBeInTheDocument();
  });

  it('closes the delete modal when Cancel is clicked', async () => {
    renderWithDevice();
    await userEvent.click(screen.getByLabelText('Delete device'));
    await screen.findByText('Confirm Deletion');
    await userEvent.click(screen.getByRole('button', { name: /cancel/i }));
    await waitFor(() => {
      expect(screen.queryByText('Confirm Deletion')).not.toBeInTheDocument();
    });
  });

  it('calls deleteDevice and navigates when the Delete button is confirmed', async () => {
    const deleteDevice = vi.fn().mockResolvedValue({});
    vi.mocked(useDevices).mockReturnValue({ ...baseDevices, deleteDevice });
    renderWithDevice();
    await userEvent.click(screen.getByLabelText('Delete device'));
    await screen.findByText('Confirm Deletion');
    await userEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    await waitFor(() => expect(deleteDevice).toHaveBeenCalledWith(mockDevice.id));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/'));
  });

  it('renders the sensor section for sensor features', () => {
    renderWithDevice();
    // mockDeviceWithValues has a temperature sensor
    expect(screen.getByRole('heading', { name: /sensors/i })).toBeInTheDocument();
  });

  it('renders feature sections in Sensors, Controls, Online order', () => {
    vi.mocked(useValues).mockReturnValue({
      ...baseValues,
      deviceWithValues: {
        ...mockDeviceWithValues,
        features: [
          makeFeatureValue({
            featureUuid: 'sensor-1',
            name: 'temperature',
            type: 'sensor',
            value: 22.5,
          }),
          makeFeatureValue({
            featureUuid: 'online-1',
            name: 'online',
            type: 'sensor',
            value: 1,
          }),
          makeFeatureValue({
            featureUuid: 'ctrl-1',
            name: 'on',
            type: 'controller',
            value: 0,
          }),
        ],
      },
    });
    renderWithDevice();

    const sensors = screen.getByRole('heading', { name: /^sensors$/i });
    const controls = screen.getByRole('heading', { name: /^controls$/i });
    const online = screen.getByRole('heading', {
      level: 2,
      name: /^online$/i,
    });

    expect(
      sensors.compareDocumentPosition(controls) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      controls.compareDocumentPosition(online) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('does not render disabled feature sections', () => {
    vi.mocked(useValues).mockReturnValue({
      ...baseValues,
      deviceWithValues: {
        ...mockDeviceWithValues,
        features: [
          makeFeatureValue({ name: 'temperature', type: 'sensor', enable: false }),
          makeFeatureValue({ name: 'on', type: 'controller', enable: false }),
          makeFeatureValue({ name: 'online', type: 'sensor', enable: false }),
        ],
      },
    });

    renderWithDevice();

    expect(screen.queryByRole('heading', { name: /^sensors$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /^controls$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /^online$/i })).not.toBeInTheDocument();
    expect(useOnline).toHaveBeenCalledWith('d1', { skip: true });
  });

  it('updates the controller switch when toggled (handleControlChange)', async () => {
    vi.mocked(useValues).mockReturnValue({
      ...baseValues,
      deviceWithValues: {
        ...mockDeviceWithValues,
        features: [
          makeFeatureValue({
            featureUuid: 'ctrl-1',
            name: 'on',
            type: 'controller',
            value: 0,
          }),
        ],
      },
    });
    renderWithDevice();
    const sw = screen.getByRole('switch');
    expect(sw).not.toBeChecked();
    await userEvent.click(sw);
    expect(sw).toBeChecked();
  });

  it('sends controller commands, clears local changes, and shows a success toast', async () => {
    const setValues = vi.fn().mockReturnValue({
      unwrap: vi.fn().mockResolvedValue({ status: 'confirmed', message: 'IR frame sent' }),
    });
    vi.mocked(useValues).mockReturnValue({
      ...baseValues,
      setValues,
      deviceWithValues: {
        ...mockDeviceWithValues,
        features: [
          makeFeatureValue({
            featureUuid: 'ctrl-1',
            name: 'on',
            type: 'controller',
            value: 0,
          }),
        ],
      },
    });
    renderWithDevice();

    await userEvent.click(screen.getByRole('switch'));
    expect(screen.getByRole('switch')).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: /send commands/i }));

    await waitFor(() => {
      expect(setValues).toHaveBeenCalledWith(
        'd1',
        expect.arrayContaining([
          expect.objectContaining({
            featureUuid: 'ctrl-1',
            value: 1,
          }),
        ]),
      );
    });
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('IR frame sent');
    });
    expect(screen.getByRole('switch')).not.toBeChecked();
  });

  it('logs an error when sending controller commands fails', async () => {
    const error = new Error('send failed');
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const setValues = vi.fn().mockReturnValue({
      unwrap: vi.fn().mockRejectedValue(error),
    });
    vi.mocked(useValues).mockReturnValue({
      ...baseValues,
      setValues,
      deviceWithValues: {
        ...mockDeviceWithValues,
        features: [
          makeFeatureValue({
            featureUuid: 'ctrl-1',
            name: 'on',
            type: 'controller',
            value: 0,
          }),
        ],
      },
    });
    renderWithDevice();

    await userEvent.click(screen.getByRole('button', { name: /send commands/i }));

    await waitFor(() => {
      expect(consoleError).toHaveBeenCalledWith('Cannot send commands', error);
      expect(toast.error).toHaveBeenCalledWith('Cannot send commands');
    });
    consoleError.mockRestore();
  });

  it('calls assignDeviceHomeRoom and navigates when settings are saved (handleSaveSettings)', async () => {
    const assignDeviceHomeRoom = vi.fn().mockResolvedValue({});
    vi.mocked(useHomes).mockReturnValue({ ...baseHomes, homes: [mockHome] });
    vi.mocked(useDevices).mockReturnValue({ ...baseDevices, assignDeviceHomeRoom });
    renderWithDevice();
    await userEvent.click(screen.getByLabelText('Device settings'));
    await screen.findByText('Device Settings');
    // device.name is '' → falls back to MAC; home + room pre-selected from location state
    const saveButton = screen.getByRole('button', { name: /^save$/i });
    expect(saveButton).not.toBeDisabled();
    await userEvent.click(saveButton);
    await waitFor(() =>
      expect(assignDeviceHomeRoom).toHaveBeenCalledWith(
        'd1',
        'AA:BB:CC:DD:EE:FF',
        'h1',
        'r1',
      ),
    );
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/'));
  });
});
