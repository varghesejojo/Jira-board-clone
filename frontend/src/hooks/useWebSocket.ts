import { useEffect, useRef, useState, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuthStore } from '../stores/authStore';

export interface WebSocketMessage {
  type: string;
  action?: string;
  notification?: any;
  event?: string;
  data?: any;
  message?: string;
}

export function useWebSocket(projectId?: string) {
  const tokens = useAuthStore((s) => s.tokens);
  const token = tokens?.access;
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const queryClient = useQueryClient();
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  const connect = useCallback(() => {
    if (!isAuthenticated || !token) {
      return;
    }

    if (socketRef.current && (socketRef.current.readyState === WebSocket.OPEN || socketRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host =
      window.location.port === '5173' || window.location.port === '3000'
        ? `${window.location.hostname}:8000`
        : window.location.host;

    const wsUrl = `${protocol}//${host}/ws/realtime/?token=${token}`;

    try {
      const ws = new WebSocket(wsUrl);
      socketRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);
        // If a project is selected, subscribe to that project channel
        if (projectId) {
          ws.send(JSON.stringify({ action: 'subscribe_project', project_id: projectId }));
        }
      };

      ws.onmessage = (event) => {
        try {
          const data: WebSocketMessage = JSON.parse(event.data);

          if (data.type === 'notification_created') {
            const notif = data.notification;
            toast.info(notif.title || 'New Notification', {
              description: notif.message,
            });
            queryClient.invalidateQueries({ queryKey: ['notifications'] });
            queryClient.invalidateQueries({ queryKey: ['notifications-unread'] });
          } else if (data.type === 'issue_reordered' || data.type === 'issue_updated') {
            queryClient.invalidateQueries({ queryKey: ['issues'] });
            queryClient.invalidateQueries({ queryKey: ['boards'] });
            queryClient.invalidateQueries({ queryKey: ['timeline'] });
            queryClient.invalidateQueries({ queryKey: ['epics'] });
            queryClient.invalidateQueries({ queryKey: ['activity-stream'] });
          }
        } catch {
          // Non-JSON or ignore
        }
      };

      ws.onclose = () => {
        setIsConnected(false);
        socketRef.current = null;
        // Reconnect after 4 seconds
        if (isAuthenticated && token) {
          reconnectTimeoutRef.current = setTimeout(() => {
            connect();
          }, 4000);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      // WS connection failure fallback
    }
  }, [isAuthenticated, token, projectId, queryClient]);

  useEffect(() => {
    connect();

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (socketRef.current) {
        socketRef.current.close();
      }
    };
  }, [connect]);

  // When projectId changes, update room subscription
  useEffect(() => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN && projectId) {
      socketRef.current.send(JSON.stringify({ action: 'subscribe_project', project_id: projectId }));
    }
  }, [projectId]);

  const sendMessage = useCallback((msg: Record<string, any>) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify(msg));
    }
  }, []);

  return { isConnected, sendMessage };
}
