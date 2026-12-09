import { Device } from './device';

export interface NotificationTextAlarm {
  deviceUuid: string;
  featureUuid: string;
  createdAt: number;
  lines: string[];
}

export interface Notification {
  id: string;
  sentAt: number;
  title: string;
  body: string;
  deviceCount: number;
  devices: Device[];
  textAlarms?: NotificationTextAlarm[];
  provider: string;
  providerMessageId: string;
}

export interface NotificationsResponse {
  notifications: Notification[];
}
