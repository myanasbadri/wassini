import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { getToken } from './api.js';

const URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '') || undefined;
let socket = null;
let socketToken = null;

function getSocket() {
  const token = getToken();
  if (!socket || socketToken !== token) {
    socket?.disconnect();
    socket = io(URL, { auth: token ? { token } : {}, transports: ['websocket', 'polling'] });
    socketToken = token;
  }
  return socket;
}

/**
 * Refetch when the server signals a change, on every (re)connect, and every 30 s as a safety net.
 * Sockets are only a signal: the API is the truth.
 * join: optional { trackingToken } or { orderId } to join one order's room.
 */
export function useLiveRefetch(event, refetch, join) {
  const refetchRef = useRef(refetch);
  refetchRef.current = refetch;
  const joinKey = join ? JSON.stringify(join) : '';

  useEffect(() => {
    const s = getSocket();
    const onChange = () => refetchRef.current();
    const onConnect = () => {
      if (joinKey) s.emit('order:join', JSON.parse(joinKey));
      refetchRef.current();
    };
    s.on('connect', onConnect);
    s.on(event, onChange);
    if (s.connected && joinKey) s.emit('order:join', JSON.parse(joinKey));
    const timer = setInterval(onChange, 30000);
    return () => {
      s.off('connect', onConnect);
      s.off(event, onChange);
      clearInterval(timer);
    };
  }, [event, joinKey]);
}
