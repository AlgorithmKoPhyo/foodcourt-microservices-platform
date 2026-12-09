'use client';

import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { SERVICES } from '@/lib/apiClient';

export function useSocketRoom(rooms = ['queue:court'], onEvent) {
  const [connected, setConnected] = useState(false);
  const roomsKey = JSON.stringify(Array.isArray(rooms) ? rooms : [rooms]);

  useEffect(() => {
    const roomList = JSON.parse(roomsKey);
    const socket = io(SERVICES.realtime, {
      transports: ['websocket', 'polling'],
      query: { rooms: roomList.join(',') },
    });

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('join', { rooms: roomList });
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.onAny((eventName, payload) => {
      if (typeof onEvent === 'function') {
        onEvent(eventName, payload);
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [roomsKey, onEvent]);

  return { connected };
}
