import { useContext, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthContext } from '../context/AuthContext';
import { connectSocket, disconnectSocket } from '../utils/socket';
import { createLogger } from '../utils/logger';
import { publishInternalNotification } from '../utils/internalNotifications';

const log = createLogger('websocket-bridge');

export default function WebSocketBridge() {
  const { user, logout } = useContext(AuthContext);

  useEffect(() => {
    let active = true;
    let socket: ReturnType<typeof connectSocket> | null = null;
    const handleConnect = () => log.info('authenticated connection');
    const handleDisconnect = (reason: string) => log.info('disconnect', { reason: reason || null });
    const handleConnectError = (error: Error) => {
      log.warn('socket authorization failed');
      if (/unauthorized|protocol_upgrade_required/i.test(error?.message || '')) void logout();
    };

    async function connectAuthenticatedSocket() {
      if (!user?.id) {
        disconnectSocket();
        return;
      }
      const token = await AsyncStorage.getItem('token');
      if (!active || !token) return;
      socket = connectSocket(token);
      socket.on('connect', handleConnect);
      socket.on('disconnect', handleDisconnect);
      socket.on('connect_error', handleConnectError);
      socket.on('notification:incoming', publishInternalNotification);
      if (socket.connected) handleConnect();
    }

    void connectAuthenticatedSocket();
    return () => {
      active = false;
      socket?.off('connect', handleConnect);
      socket?.off('disconnect', handleDisconnect);
      socket?.off('connect_error', handleConnectError);
      socket?.off('notification:incoming', publishInternalNotification);
      disconnectSocket();
    };
  }, [logout, user?.id]);

  return null;
}
