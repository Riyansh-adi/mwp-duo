const mongoose = require('mongoose');

const roomSchema = new mongoose.Schema({
  roomCode: { type: String, required: true, unique: true },
  hostSocketId: { type: String },
  hostUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now },
  videoState: {
    isPlaying: { type: Boolean, default: false },
    currentTime: { type: Number, default: 0 },
    lastUpdated: { type: Date, default: Date.now }
  },
  settings: {
    hostOnlyControls: { type: Boolean, default: false },
    maxUsers: { type: Number, default: 10 }
  }
});

module.exports = mongoose.model('Room', roomSchema);
