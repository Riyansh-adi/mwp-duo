const activeRooms = new Map();

const getRoomState = (roomCode) => {
  if (!activeRooms.has(roomCode)) {
    activeRooms.set(roomCode, {
      isPlaying: false,
      currentTime: 0,
      playbackRate: 1,
      lastUpdated: Date.now(),
      users: new Map()
    });
  }
  return activeRooms.get(roomCode);
};

const getCanonicalTime = (roomState) => {
  if (!roomState.isPlaying) return roomState.currentTime;
  const elapsed = (Date.now() - roomState.lastUpdated) / 1000;
  const rate = roomState.playbackRate !== undefined ? roomState.playbackRate : 1;
  return roomState.currentTime + (elapsed * rate);
};

const updatePlaybackState = (roomCode, isPlaying, currentTime, playbackRate) => {
  const room = getRoomState(roomCode);
  room.isPlaying = isPlaying;
  room.currentTime = currentTime;
  if (playbackRate !== undefined) room.playbackRate = playbackRate;
  room.lastUpdated = Date.now();
  return room;
};

module.exports = {
  activeRooms,
  getRoomState,
  getCanonicalTime,
  updatePlaybackState
};
