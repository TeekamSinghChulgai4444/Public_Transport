import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:8080/ws';

export function subscribeToVehicleUpdates(
  onUpdate: () => void,
  onConnectionChange: (connected: boolean) => void
): () => void {
  const client = new Client({
    webSocketFactory: () => new SockJS(WS_URL),
    reconnectDelay: 3500,
    onConnect: () => {
      onConnectionChange(true);
      client.subscribe('/topic/vehicles', () => {
        onUpdate();
      });
    },
    onDisconnect: () => onConnectionChange(false),
    onWebSocketClose: () => onConnectionChange(false),
    onStompError: () => onConnectionChange(false)
  });

  client.activate();

  return () => {
    void client.deactivate();
  };
}
