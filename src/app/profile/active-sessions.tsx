import { useState } from 'react';
import {
  ActionIcon,
  Alert,
  Button,
  Loader,
  Modal,
  Text,
  Title,
} from '@mantine/core';
import { IconLogout } from '@tabler/icons-react';
import { useNavigate } from 'react-router-dom';
import { logError } from '../../utils/logger';

import { useAuth } from '../../hooks/useAuth';
import {
  useGetSessionsQuery,
  useRevokeSessionsMutation,
} from '../../services/profile';

import styles from './active-sessions.module.scss';

interface Revocation {
  id?: string;
  label: string;
  message: string;
  signsOut: boolean;
}

export function ActiveSessions() {
  const {
    data: sessions,
    isFetching,
    isError,
    refetch,
  } = useGetSessionsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [revoke, { isLoading }] = useRevokeSessionsMutation();
  const [pending, setPending] = useState<Revocation | null>(null);
  const { logout } = useAuth();
  const navigate = useNavigate();

  async function confirmRevocation() {
    if (!pending) {
      return;
    }

    try {
      await revoke(pending.id).unwrap();
    } catch (err) {
      logError('Could not revoke sessions. Please try again.', err);
      return;
    }
    setPending(null);
    if (pending.signsOut) {
      logout();
      navigate('/login', { replace: true });
    } else {
      void refetch();
    }
  }

  const sortedSessions = [...(sessions ?? [])].sort(
    (a, b) => Number(b.current) - Number(a.current),
  );
  const hasOtherSessions = sortedSessions.some((session) => !session.current);

  return (
    <section className={styles['active-sessions']}>
      <Title order={2} size="h4">
        Active sessions
      </Title>
      {isError ? (
        <Alert color="red" title="Could not load sessions">
          <Button size="xs" variant="subtle" onClick={() => void refetch()}>
            Retry
          </Button>
        </Alert>
      ) : isFetching ? (
        <Loader size="sm" aria-label="Loading sessions" />
      ) : sortedSessions.length > 0 ? (
        <>
          {sortedSessions.map((session) => (
            <div key={session.id} className={styles['session-card']}>
              <div className={styles['session-heading']}>
                <Text fw={600}>
                  {session.clientType === 'mobile' ? 'Android' : 'Web'}
                  {session.current && ' (Current session)'}
                </Text>
                {!session.current && (
                  <ActionIcon
                    size="lg"
                    color="red"
                    aria-label="Revoke session"
                    onClick={() =>
                      setPending({
                        id: session.id,
                        label: 'Revoke this session',
                        message: 'The selected session will be signed out.',
                        signsOut: false,
                      })
                    }
                  >
                    <IconLogout size={20} stroke={1.5} />
                  </ActionIcon>
                )}
              </div>
              <Text size="sm">
                Signed in {new Date(session.startedAt).toLocaleString()}
              </Text>
              <Text size="sm">
                Last refreshed{' '}
                {new Date(session.lastRefreshedAt).toLocaleString()}
              </Text>
              <Text size="sm">
                Expires {new Date(session.expiresAt).toLocaleString()}
              </Text>
            </div>
          ))}
          <div className={styles['session-actions']}>
            <Button
              color="red.9"
              leftSection={<IconLogout size={18} />}
              disabled={!hasOtherSessions}
              onClick={() =>
                setPending({
                  id: 'others',
                  label: 'Revoke other sessions',
                  message: 'All other sessions will be signed out.',
                  signsOut: false,
                })
              }
            >
              Revoke other sessions
            </Button>
            <Button
              color="red.9"
              leftSection={<IconLogout size={18} />}
              onClick={() =>
                setPending({
                  label: 'Revoke all sessions',
                  message:
                    'All sessions will be signed out. This will sign you out here as well.',
                  signsOut: true,
                })
              }
            >
              Revoke all sessions
            </Button>
          </div>
        </>
      ) : (
        <Text size="sm">No active sessions</Text>
      )}
      <Modal
        opened={pending !== null}
        onClose={() => !isLoading && setPending(null)}
        title={pending?.label}
        centered
      >
        <div className={styles['confirmation-content']}>
          <Text size="sm" className={styles['confirmation-message']}>
            {pending?.message}
          </Text>
          <div className={styles['confirmation-actions']}>
            <Button
              variant="default"
              disabled={isLoading}
              onClick={() => setPending(null)}
            >
              Cancel
            </Button>
            <Button
              color="red"
              loading={isLoading}
              onClick={() => void confirmRevocation()}
            >
              Confirm
            </Button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
