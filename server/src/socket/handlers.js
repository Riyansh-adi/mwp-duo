const { getRoomState, updatePlaybackState, getCanonicalTime } = require('./syncEngine');

module.exports = (io, socket) => {

// ================= JOIN ROOM =================
socket.on('join-room', ({ roomCode, nickname }) => {
try {
roomCode = roomCode.toUpperCase();
console.log("JOIN EVENT:", roomCode, nickname);

  const room = getRoomState(roomCode);

  if (!room) {
    console.log("Room not found:", roomCode);
    return socket.emit("error", "Room does not exist");
  }

  socket.join(roomCode);

  const isHost = room.users.size === 0;

  const user = {
    socketId: socket.id,
    nickname,
    isHost
  };

  room.users.set(socket.id, user);

  // Send current room state to new user
  socket.emit('room:state', {
    videoState: {
      isPlaying: room.isPlaying,
      currentTime: getCanonicalTime(room),
      playbackRate: room.playbackRate,
      lastUpdated: Date.now()
    },
    users: Array.from(room.users.values())
  });

  // Notify others
  socket.to(roomCode).emit('room:user-joined', { user });

  socket.data = { roomCode, nickname };

} catch (err) {
  console.error("JOIN ERROR:", err);
  socket.emit("error", "Failed to join room");
}

});

// ================= VIDEO EVENTS =================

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

const room = updatePlaybackState(
  roomCode,
  getRoomState(roomCode).isPlaying,
  currentTime,
  playbackRate
);

io.to(roomCode).emit('video:state-update', {
  isPlaying: room.isPlaying,
  currentTime,
  playbackRate: room.playbackRate,
  lastUpdated: room.lastUpdated
});

});

// ================= SYNC CHECK =================

socket.on('sync:check', ({ clientTime }) => {
const { roomCode } = socket.data;
if (!roomCode) return;

const room = getRoomState(roomCode);
const canonicalTime = getCanonicalTime(room);

const drift = Math.abs(clientTime - canonicalTime);

if (drift > 1.0) {
  socket.emit('sync:correction', {
    canonicalTime,
    isPlaying: room.isPlaying
  });
}

});

// ================= CHAT =================

socket.on('chat:message', ({ content }) => {
const { roomCode, nickname } = socket.data;
if (!roomCode) return;

io.to(roomCode).emit('chat:new-message', {
  socketId: socket.id,
  nickname,
  content,
  timestamp: Date.now()
});

});

// ================= LEAVE / DISCONNECT =================

const handleLeave = () => {
const { roomCode } = socket.data;
if (!roomCode) return;

const room = getRoomState(roomCode);
if (!room) return;

const user = room.users.get(socket.id);
room.users.delete(socket.id);

io.to(roomCode).emit('room:user-left', {
  socketId: socket.id
});

// Host transfer
if (user?.isHost && room.users.size > 0) {
  const nextUser = Array.from(room.users.values())[0];
  nextUser.isHost = true;

  io.to(roomCode).emit('room:host-changed', {
    newHostId: nextUser.socketId
  });
}

};

socket.on('disconnect', handleLeave);

socket.on('leave-room', () => {
const { roomCode } = socket.data;
if (roomCode) {
handleLeave();
socket.leave(roomCode);
socket.data = {};
}
});

};
