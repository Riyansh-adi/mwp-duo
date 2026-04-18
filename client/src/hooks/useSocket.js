import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';

// Use env var or default local server for development
const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:10000';

export const useSocket = () => {
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    const s = io(SERVER_URL);
    setSocket(s);
    return () => {
      s.disconnect();
    };
  }, []);

  return socket;
};
