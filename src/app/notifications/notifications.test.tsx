import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '../../test-utils';

import { useNotifications } from '../../hooks/useNotifications';
import { mockNotificationsResponse } from '../../test-fixtures';
import { getPrettyDateFromUnixEpoch } from '../../utils/dateUtils';
import Notifications from './notifications';

vi.mock('../../hooks/useNotifications');

describe('Notifications', () => {
  it('renders a compact notification list with number, description, devices, and date', () => {
    vi.mocked(useNotifications).mockReturnValue({
      notifications: mockNotificationsResponse.notifications,
      loading: false,
      notificationsError: undefined,
    });

    render(<Notifications />);

    expect(screen.getByRole('heading', { name: /^notifications$/i })).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('Device is offline')).toBeInTheDocument();
    expect(screen.getByText('Kitchen sensor')).toBeInTheDocument();
    expect(
      screen.getByText(
        getPrettyDateFromUnixEpoch(
          mockNotificationsResponse.notifications[0]?.sentAt ?? 0,
        ),
      ),
    ).toBeInTheDocument();
  });

  it('keeps multiline reports collapsed and preserves the report lines', () => {
    const lines = ['Protocol: LG2', '', '    +3088 -9710'];
    vi.mocked(useNotifications).mockReturnValue({
      notifications: mockNotificationsResponse.notifications
        .slice(0, 1)
        .map((notification) => ({
          ...notification,
          body: 'Alarm: text',
          textAlarms: [
            {
              deviceUuid: 'receiver',
              featureUuid: 'capture',
              createdAt: notification.sentAt,
              lines,
            },
          ],
        })),
      loading: false,
      notificationsError: undefined,
    });

    render(<Notifications />);

    const summary = screen.getByText('Protocol: LG2 (3 lines)');
    const details = summary.closest('details');
    expect(details).not.toHaveAttribute('open');
    summary.click();
    expect(details).toHaveAttribute('open');
    expect(details?.querySelector('pre')?.textContent).toBe(lines.join('\n'));
  });

  it('renders an empty state', () => {
    vi.mocked(useNotifications).mockReturnValue({
      notifications: [],
      loading: false,
      notificationsError: undefined,
    });

    render(<Notifications />);

    expect(screen.getByText(/no notifications found/i)).toBeInTheDocument();
  });
});
