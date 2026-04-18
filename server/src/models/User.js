const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  nickname: { type: String, required: true },
  avatarColor: { type: String, default: '#F13E93' },
  roomCode: { type: String, required: true },
  socketId: { type: String, required: true },
  isHost: { type: Boolean, default: false },
  joinedAt: { type: Date, default: Date.now },
  isOnline: { type: Boolean, default: true }
});

module.exports = mongoose.model('User', userSchema);
