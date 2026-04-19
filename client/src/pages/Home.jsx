import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

export default function Home() {
  const [mode, setMode] = useState('create');
  const [nickname, setNickname] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!nickname.trim()) return alert('Please enter a nickname');

    if (mode === 'create') {
      try {
        const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'https://mwp-duo.onrender.com';
        const res = await fetch(`${SERVER_URL}/create-room`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            nickname: nickname
          })
        });

        if (!res.ok) {
          const errorData = await res.json().catch(() => ({}));
          throw new Error(errorData.error || `HTTP error! status: ${res.status}`);
        }

        const data = await res.json();
        navigate(`/room/${data.roomCode}`, { state: { nickname } });
      } catch (err) {
        console.error('Error creating room:', err);
        alert('Failed to create room: ' + err.message);
      }
    } else {
      if (!roomCode.trim()) return alert('Please enter a room code');
      navigate(`/room/${roomCode.toUpperCase()}`, { state: { nickname } });
    }
  };

  return (
    <div className="home-container">
      <div className="glass-panel home-card">
        <h1 className="brand-title">SyncWatch</h1>
        <p className="brand-subtitle">Watch movies together, perfectly in sync.</p>
        
        <div className="action-switch">
          <button 
            type="button" 
            className={`btn ${mode === 'create' ? 'active' : ''}`}
            onClick={() => setMode('create')}
          >
            Create Room
          </button>
          <button 
            type="button" 
            className={`btn ${mode === 'join' ? 'active' : ''}`}
            onClick={() => setMode('join')}
          >
            Join Room
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Nickname</label>
            <input 
              type="text" 
              className="input-field" 
              placeholder="Your magical name..."
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              required
              maxLength={15}
            />
          </div>

          {mode === 'join' && (
            <div className="form-group">
              <label>Room Code</label>
              <input 
                type="text" 
                className="input-field" 
                placeholder="e.g. X7K9P2"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value)}
                required
                maxLength={6}
                style={{ textTransform: 'uppercase' }}
              />
            </div>
          )}

          <button type="submit" className="btn" style={{ width: '100%', marginTop: '1rem' }}>
            {mode === 'create' ? 'Start Watching' : 'Join Party'}
          </button>
        </form>
      </div>
    </div>
  );
}
