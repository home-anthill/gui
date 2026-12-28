import { HttpResponse, http } from 'msw';
import { Provider } from 'react-redux';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { getToken, setToken } from '../../auth/auth-utils';
import { AuthProvider } from '../../hooks/useAuth';
import { server } from '../../mocks/server';
import { makeTestStore } from '../../test-store';
import { render, screen, waitFor } from '../../test-utils';
import { ActiveSessions } from './active-sessions';

it('revokes other sessions and clears the local token after revoking all sessions', async () => {
  const dates = {
    startedAt: '2026-12-28T09:00:00Z',
    lastRefreshedAt: '2026-12-28T10:00:00Z',
    expiresAt: '2027-01-04T10:00:00Z',
  };
  const current = { ...dates, id: 'web-session', clientType: 'web', current: true };
  const other = { ...dates, id: 'mobile-session', clientType: 'mobile', current: false };
  let sessions = [other, current];
  const revokeAll = vi.fn();
  server.use(
    http.get('/api/sessions', () => HttpResponse.json(sessions)),
    http.delete('/api/sessions/others', () => {
      sessions = [current];
      return new HttpResponse(null, { status: 204 });
    }),
    http.delete('/api/sessions', () => {
      revokeAll();
      return new HttpResponse(null, { status: 204 });
    }),
  );
  setToken('test-token');
  render(
    <Provider store={makeTestStore()}>
      <AuthProvider><ActiveSessions /></AuthProvider>
    </Provider>,
  );

  const user = userEvent.setup();
  expect(await screen.findByText('Web (Current session)')).toBeInTheDocument();
  expect(screen.getByText('Android')).toBeInTheDocument();
  const android = screen.getByText('Android');
  expect(screen.getByText('Web (Current session)').compareDocumentPosition(android) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getAllByRole('button', { name: 'Revoke session' })).toHaveLength(1);
  await user.click(screen.getByRole('button', { name: 'Revoke other sessions' }));
  await user.click(await screen.findByRole('button', { name: 'Confirm' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Revoke other sessions' })).toBeDisabled());
  expect(getToken()).toBe('test-token');

  await user.click(screen.getByRole('button', { name: 'Revoke all sessions' }));
  await user.click(await screen.findByRole('button', { name: 'Confirm' }));
  await waitFor(() => expect(getToken()).toBeNull());
  expect(revokeAll).toHaveBeenCalledOnce();
});
