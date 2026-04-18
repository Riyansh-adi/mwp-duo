const { getRoomState, updatePlaybackState, getCanonicalTime } = require('./syncEngine');

module.exports = (io, socket) => {

  socket.on('room:join', ({ roomCode, nickname }) => {
    socket.join(roomCode);
    const room = getRoomState(roomCode);

    // Determine if this is the first user (make them host)
    const isHost = room.users.size === 0;

    const user = { socketId: socket.id, nickname, isHost };
    room.users.set(socket.id, user);

    // Give them the full state
    socket.emit('room:state', {
      videoState: {
        isPlaying: room.isPlaying,
        currentTime: getCanonicalTime(room),
        playbackRate: room.playbackRate,
        lastUpdated: Date.now()
      },
      users: Array.from(room.users.values())
    });

    // Announce to others
    socket.to(roomCode).emit('room:user-joined', { user });

    // Save to socket for easy lookup on disconnect
    socket.data = { roomCode, nickname };
  });

  socket.on('video:play', ({ currentTime }) => {
    const { roomCode } = socket.data;
    if (!roomCode) return;
    const room = updatePlaybackState(roomCode, true, currentTime);
    io.to(roomCode).emit('video:state-update', {
      isPlaying: room.isPlaying,
      currentTime,
      playbackRate: room.playbackRate,
      lastUpdated: room.lastUpdated
    });
  });

  socket.on('video:pause', ({ currentTime }) => {
    const { roomCode } = socket.data;
    if (!roomCode) return;
    const room = updatePlaybackState(roomCode, false, currentTime);
    io.to(roomCode).emit('video:state-update', {
      isPlaying: room.isPlaying,
      currentTime,
      playbackRate: room.playbackRate,
      lastUpdated: room.lastUpdated
    });
  });

  socket.on('video:seek', ({ currentTime }) => {
    const { roomCode } = socket.data;
    if (!roomCode) return;
    const room = getRoomState(roomCode);
    updatePlaybackState(roomCode, room.isPlaying, currentTime);
    io.to(roomCode).emit('video:state-update', {
      isPlaying: room.isPlaying,
      currentTime,
      playbackRate: room.playbackRate,
      lastUpdated: room.lastUpdated
    });
  });

  socket.on('video:ratechange', ({ playbackRate, currentTime }) => {
    const { roomCode } = socket.data;
    if (!roomCode) return;
    const room = updatePlaybackState(roomCode, getRoomState(roomCode).isPlaying, currentTime, playbackRate);
    io.to(roomCode).emit('video:state-update', {
      isPlaying: room.isPlaying,
      currentTime,
      playbackRate: room.playbackRate,
      lastUpdated: room.lastUpdated
    });
  });

  socket.on('sync:check', ({ clientTime }) => {
    const { roomCode } = socket.data;
    if (!roomCode) return;
    const room = getRoomState(roomCode);

    const canonicalTime = getCanonicalTime(room);
    const drift = Math.abs(clientTime - canonicalTime);

    // If drift is over 1s, force them to sync
    if (drift > 1.0) {
      socket.emit('sync:correction', { canonicalTime, isPlaying: room.isPlaying });
    }
  });

  socket.on('chat:message', ({ content }) => {
    const { roomCode, nickname } = socket.data;
    if (!roomCode) return;

    const timestamp = Date.now();
    // Broadcast immediately
    io.to(roomCode).emit('chat:new-message', {
      socketId: socket.id,
      nickname,
      content,
      timestamp
    });
  });

  const handleLeave = () => {
    const { roomCode } = socket.data;
    if (!roomCode) return;

    const room = getRoomState(roomCode);
    if (room) {
      const user = room.users.get(socket.id);
      room.users.delete(socket.id);

      io.to(roomCode).emit('room:user-left', { socketId: socket.id });

      // Host transfer
      if (user?.isHost && room.users.size > 0) {
        const nextUser = Array.from(room.users.values())[0];
        nextUser.isHost = true;
        io.to(roomCode).emit('room:host-changed', { newHostId: nextUser.socketId });
      }
    }
  };

  socket.on('disconnect', handleLeave);

  socket.on('room:leave', () => {
    const { roomCode } = socket.data;
    if (roomCode) {
      handleLeave();
      socket.leave(roomCode);
      socket.data = {};
    }
  });
};
