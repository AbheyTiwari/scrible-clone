import { useEffect, useRef, useCallback } from 'react';
import { WS_EVENTS } from '../utils/ws-events';

const WS_RECONNECT_DELAY = 2000;
const PING_INTERVAL = 25000;

export interface UseWebSocketOptions {
  roomId: string;
  playerId: string;
  onMessage: (event: { type: string; payload: unknown }) => void;
  enabled: boolean;
}

export function useWebSocket({ roomId, playerId, onMessage, enabled }: UseWebSocketOptions) {
  const wsRef = useRef<WebSocket | null>(null);
  const pingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const connect = useCallback(() => {
    if (!enabled || !roomId || !playerId) return;

    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const url = `${protocol}://${window.location.host}/ws/${roomId}/${playerId}`;
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('[WS] Connected');
      // Start ping keepalive
      pingRef.current = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: WS_EVENTS.PING }));
        }
      }, PING_INTERVAL);
    };

    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.type !== WS_EVENTS.PONG) {
          onMessage(msg);
        }
      } catch {
        console.warn('[WS] Failed to parse message', e.data);
      }
    };

    ws.onclose = () => {
      console.log('[WS] Disconnected');
      if (pingRef.current) clearInterval(pingRef.current);
      if (mountedRef.current && enabled) {
        reconnectRef.current = setTimeout(connect, WS_RECONNECT_DELAY);
      }
    };

    ws.onerror = (e) => {
      console.error('[WS] Error', e);
      ws.close();
    };
  }, [roomId, playerId, onMessage, enabled]);

  const send = useCallback((event: { type: string; payload?: unknown }) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(event));
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    connect();
    return () => {
      mountedRef.current = false;
      if (pingRef.current) clearInterval(pingRef.current);
      if (reconnectRef.current) clearTimeout(reconnectRef.current);
      wsRef.current?.close();
    };
  }, [connect]);

  return { send };
}
