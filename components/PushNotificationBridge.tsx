import { useContext, useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { AuthContext } from '../context/AuthContext';
import { api } from '../utils/api';
import { createLogger } from '../utils/logger';
import { hasSeenNotificationId, markNotificationSeen } from '../utils/notificationDeduper';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: AppState.currentState !== 'active',
    shouldShowList: AppState.currentState !== 'active',
  }),
});

const DEVICE_ID_KEY = 'push-device-id';
const DEFAULT_NOTIFICATION_SOUND = 'doorbell.wav';
const DEFAULT_NOTIFICATION_CHANNEL = 'doorbell';
const log = createLogger('push-bridge');

async function getDeviceId() {
  const existing = await AsyncStorage.getItem(DEVICE_ID_KEY);
  if (existing) return existing;

  const generated = `device-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  await AsyncStorage.setItem(DEVICE_ID_KEY, generated);
  return generated;
}

function getProjectId() {
  return (
    Constants.expoConfig?.extra?.eas?.projectId ||
    Constants.easConfig?.projectId ||
    null
  );
}

async function ensureAndroidNotificationChannel() {
  if (Platform.OS !== 'android') return;

  await Notifications.setNotificationChannelAsync(DEFAULT_NOTIFICATION_CHANNEL, {
    name: 'Doorbell',
    importance: Notifications.AndroidImportance.HIGH,
    sound: DEFAULT_NOTIFICATION_SOUND,
    vibrationPattern: [0, 300, 200, 300],
  });
}

function extractNotificationData(item: any) {
  return item?.notification?.request?.content?.data || item?.request?.content?.data || {};
}

function getNotificationId(data: any) {
  return typeof data?.notificationId === 'string' && data.notificationId.trim()
    ? data.notificationId.trim()
    : null;
}

function getConversationId(data: any) {
  const value = data?.conversationId || data?.callId || data?.params?.callId;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function getResponseIdentity(response: any, data: any) {
  const notificationId = getNotificationId(data);
  const requestIdentifier = response?.notification?.request?.identifier || response?.request?.identifier;

  return notificationId || requestIdentifier || [
    data?.screen || '',
    getConversationId(data) || '',
    data?.type || '',
    data?.message || '',
  ].join('|');
}

function navigateFromNotification(data: any) {
  const notificationId = getNotificationId(data);
  const targetConversationId = getConversationId(data);

  log.info('navigate:start');

  if (notificationId && hasSeenNotificationId(notificationId)) {
    log.info('navigate:skip-seen');
    return;
  }

  if (notificationId) {
    log.info('navigate:mark-seen');
    markNotificationSeen(notificationId);
  }

  const screen = typeof data?.screen === 'string' && data.screen.trim() ? data.screen.trim() : null;
  if (!screen && !targetConversationId) {
    log.warn('navigate:missing-target');
    return false;
  }

  if (targetConversationId) {
    router.push(`/chat/${encodeURIComponent(targetConversationId)}`);
    log.info('navigate:done');
    return true;
  }

  const pathname = screen || '/chat/[callId]';
  const params = {
    ...(data?.params && typeof data.params === 'object' ? data.params : {}),
    ...(targetConversationId ? { callId: targetConversationId } : {}),
  };

  router.push({
    pathname,
    params,
  });

  log.info('navigate:done');

  return true;
}

export default function PushNotificationBridge() {
  const { user } = useContext(AuthContext);
  const registrationRef = useRef<{ userId: string | null; token: string | null }>({
    userId: null,
    token: null,
  });
  const appStateRef = useRef(AppState.currentState);
  const handledResponseKeysRef = useRef(new Set<string>());

  useEffect(() => {
    let active = true;
    let receivedSubscription: Notifications.Subscription | null = null;
    let responseSubscription: Notifications.Subscription | null = null;
    let appStateSubscription: any = null;

    async function registerPushToken() {
      try {
        if (!user?.id) {
          log.warn('register:skip-no-user');
          return;
        }

        const projectId = getProjectId();
        if (!projectId) {
          log.warn('register:skip-no-project-id');
          return;
        }

        log.info('register:start', { platform: Platform.OS });

        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        let finalStatus = existingStatus;

        if (existingStatus !== 'granted') {
          const { status } = await Notifications.requestPermissionsAsync();
          finalStatus = status;
        }

        if (finalStatus !== 'granted') {
          log.warn('register:permission-denied', { status: finalStatus });
          return;
        }

        const deviceId = await getDeviceId();
        const tokenResponse = await Notifications.getExpoPushTokenAsync({ projectId });
        const expoPushToken = tokenResponse?.data;
        if (!expoPushToken || !active) return;

        if (
          registrationRef.current.token === expoPushToken &&
          registrationRef.current.userId === (user?.id || null)
        ) {
          return;
        }

        await api.post('/notifications/push-tokens', {
          expoPushToken,
          deviceId,
          platform: Platform.OS,
          expoProjectId: projectId,
          appVersion: Constants.expoConfig?.version || null,
          metadata: {
            isDevice: Device.isDevice,
            modelName: Device.modelName || null,
            osName: Device.osName || null,
            osVersion: Device.osVersion || null,
          },
        });

        registrationRef.current = {
          userId: user?.id || null,
          token: expoPushToken,
        };

        log.info('register:done');
      } catch {
        log.warn('register:failed');
        // Keep the bridge non-blocking.
      }
    }

    async function handleResponse(response: any) {
      const actionIdentifier = response?.actionIdentifier;
      const data = extractNotificationData(response);
      const notificationId = getNotificationId(data);
      const responseKey = getResponseIdentity(response, data);

      log.info('response:received', { hasAction: Boolean(actionIdentifier) });

      if (handledResponseKeysRef.current.has(responseKey)) {
        log.info('response:skip-duplicate');
        return;
      }

      if (notificationId && hasSeenNotificationId(notificationId)) {
        log.info('response:skip-seen');
        return;
      }

      // Claim synchronously before router.push so bootstrap and the listener
      // cannot both navigate for the same native notification response.
      handledResponseKeysRef.current.add(responseKey);
      if (handledResponseKeysRef.current.size > 100) {
        const first = handledResponseKeysRef.current.values().next().value;
        if (first) handledResponseKeysRef.current.delete(first);
      }

      const navigated = navigateFromNotification(data);
      if (!navigated) {
        log.info('response:skip-no-navigation-target');
      }

      try {
        await Notifications.clearLastNotificationResponseAsync();
        log.info('response:cleared-last-response');
      } catch {
        // Ignore clearing issues; navigation already happened.
        log.warn('response:clear-failed', { responseKey });
      }
    }

    async function bootstrap() {
      log.info('bootstrap:start', { platform: Platform.OS });
      await ensureAndroidNotificationChannel();
      await registerPushToken();

      const lastResponse = await Notifications.getLastNotificationResponseAsync();
      log.info('bootstrap:last-response', {
        hasLastResponse: Boolean(lastResponse),
      });
      if (lastResponse) {
        await handleResponse(lastResponse);
      }

      try {
        await Notifications.clearLastNotificationResponseAsync();
        log.info('bootstrap:cleared-last-response');
      } catch {
        // Ignore clearing issues on bootstrap.
        log.warn('bootstrap:clear-failed');
      }
    }

    bootstrap();

    appStateSubscription = AppState.addEventListener('change', (nextState) => {
      const wasBackground = /inactive|background/.test(appStateRef.current);
      appStateRef.current = nextState;

      if (nextState === 'active' && wasBackground) {
        registerPushToken();
      }
    });

    receivedSubscription = Notifications.addNotificationReceivedListener((notification) => {
      const data = extractNotificationData(notification);
      const notificationId = getNotificationId(data);
      log.info('received', { hasTarget: Boolean(getConversationId(data)) });

      if (notificationId && hasSeenNotificationId(notificationId)) {
        log.info('received:skip-seen');
        return;
      }

      log.info('received:accepted');
    });

    responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
      log.info('response-listener-fired');
      handleResponse(response).catch(() => {});
    });

    return () => {
      active = false;
      receivedSubscription?.remove();
      responseSubscription?.remove();
      appStateSubscription?.remove();
    };
  }, [user?.id, user?.role]);

  return null;
}
