import { useEffect, useState } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { useSocket } from '../hooks/useSocket';
import VideoPlayer from '../components/VideoPlayer';
import ChatPanel from '../components/ChatPanel';
import { MdContentCopy } from 'react-icons/md';

export default function Room() {
  const { roomCode } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const socket = useSocket();

  const [users, setUsers] = useState([]);
  const [messages, setMessages] = useState([]);

  const nickname = location.state?.nickname;

  useEffect(() => {
    if (!nickname) {
      navigate('/', { replace: true });
      return;
    }
    if (!socket) return;

    const handleConnect = () => socket.emit('room:join', { roomCode, nickname });

    if (socket.connected) {
      handleConnect();
    } else {
      socket.on('connect', handleConnect);
    }

    socket.on('room:state', ({ users }) => {
      setUsers(users);
    });

    socket.on('room:user-joined', ({ user }) => {
      setUsers(prev => [...prev, user]);
      setMessages(prev => [...prev, { system: true, content: `${user.nickname} joined the room`, id: Date.now() }]);
    });

    socket.on('room:user-left', ({ socketId }) => {
      setUsers(prev => {
        const u = prev.find(x => x.socketId === socketId);
        if (u) {
          setMessages(msgs => [...msgs, { system: true, content: `${u.nickname} left`, id: Date.now() }]);
        }
        return prev.filter(x => x.socketId !== socketId);
      });
    });

    socket.on('chat:new-message', (msg) => {
      setMessages(prev => [...prev, msg]);
    });

    return () => {
      socket.off('connect');
      socket.off('room:state');
      socket.off('room:user-joined');
      socket.off('room:user-left');
      socket.off('chat:new-message');
    };
  }, [socket, roomCode, nickname, navigate]);

  const copyRoomCode = () => {
    navigator.clipboard.writeText(roomCode);
    alert('Room code copied!');
  };

  const handleLeaveRoom = () => {
    if (socket) socket.emit('room:leave');
    navigate('/', { replace: true });
  };

  if (!nickname) return null;

  return (
    <div className="room-layout">
      <div className="room-main">
        <header className="room-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
            <h2>SyncWatch</h2>
            <div className="room-code-badge" onClick={copyRoomCode} style={{ cursor: 'pointer' }} title="Copy Code">
              {roomCode} <MdContentCopy size={14} />
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
            <div className="user-list">
              {users.map(u => (
                <div key={u.socketId} className="avatar" title={u.nickname} style={{ background: u.isHost ? 'orange' : 'var(--primary)' }}>
                  {u.nickname.substring(0, 2)}
                </div>
              ))}
            </div>
            <button
              className="btn"
              style={{ padding: '6px 16px', fontSize: '0.85rem', background: '#ccc', color: '#333', border: 'none', boxShadow: 'none' }}
              onClick={handleLeaveRoom}
            >
              Leave
            </button>
          </div>
        </header>

        <VideoPlayer socket={socket} />
      </div>

      <ChatPanel
        messages={messages}
        onSendMessage={(content) => socket?.emit('chat:message', { content })}
        currentSocketId={socket?.id}
      />
    </div>
  );
}
