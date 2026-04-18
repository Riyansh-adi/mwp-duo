const express = require('express');
const { nanoid } = require('nanoid');
const { activeRooms } = require('../socket/syncEngine');
const router = express.Router();

// Generate room code and create room
router.post('/', (req, res) => {
  try {
    const roomCode = nanoid(6).toUpperCase();
    activeRooms.set(roomCode, {
      isPlaying: false,
      currentTime: 0,
      playbackRate: 1,
      lastUpdated: Date.now(),
      users: new Map()
    });
    res.status(201).json({ roomCode });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create room' });
  }
});

// Check if room exists
router.get('/:code', (req, res) => {
  try {
    const roomCode = req.params.code.toUpperCase();
    if (!activeRooms.has(roomCode)) {
      return res.status(404).json({ error: 'Room not found' });
    }
    res.json({ roomCode });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
