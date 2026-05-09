import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { SocketContext } from './socket-context';

export function SocketProvider({ children }) {
  const socketRef = useRef(null);
  const [status, setStatus] = useState('connecting'); // connected | disconnected | connecting

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlToken = params.get('token');
    if (urlToken) {
      localStorage.setItem('gravity_access_token', urlToken);
      params.delete('token');
      const nextQuery = params.toString();
      const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }
    const token = urlToken || localStorage.getItem('gravity_access_token') || '';

    // Connect to the server - in prod this is same origin, in dev proxied via vite
    const socket = io({
      auth: { token },
      transports: ['websocket'],
      reconnectionDelay: 1000,
      reconnectionAttempts: Infinity,
    });

    socketRef.current = socket;

    socket.on('connect',    () => setStatus('connected'));
    socket.on('disconnect', () => setStatus('disconnected'));
    socket.on('connect_error', () => setStatus('disconnected'));

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  const emit = (event, data) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit(event, data);
    }
  };

  const on = (event, handler) => {
    const socket = socketRef.current;
    if (!socket) return () => {};
    socket.on(event, handler);
    return () => socket.off(event, handler);
  };

  return (
    <SocketContext.Provider value={{ emit, on, status }}>
      {children}
    </SocketContext.Provider>
  );
}
