const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
require('dotenv').config();
const connectDB = require('./config/db');

// Connect to database securely without crashing server
connectDB();

const roomRoutes = require('./routes/roomRoutes');
const registerHandlers = require('./socket/handlers');

const app = express();
const server = http.createServer(app);

// Configure CORS for production frontend
const allowedOrigins = [
  'https://mwp-duo.vercel.app', 
  'http://localhost:5173', 
  'http://localhost:3000'
];

const corsOptions = {
  origin: function(origin, callback) {
    // Allow requests with no origin (like mobile apps, curl) or if origin is in the allowed list
    if (!origin || allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  credentials: true
};

app.use(cors(corsOptions));

// Parsing JSON body with error handling for malformed JSON
app.use((req, res, next) => {
  express.json()(req, res, (err) => {
    if (err) {
      console.error('JSON parsing error:', err.message);
      return res.status(400).json({ error: 'Invalid JSON payload format' });
    }
    next();
  });
});

// Configure Socket.IO CORS
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
    credentials: true
  }
});

// Validation middleware for POST requests
const validateBody = (req, res, next) => {
  if (req.method === 'POST') {
    if (!req.body) {
      return res.status(400).json({ error: 'Request body is required' });
    }
  }
  next();
};

app.use(validateBody);

// Routes
app.use('/api/rooms', roomRoutes);

// Explicit handlers for /create-room to fix frontend fetching failures and crashes
const { nanoid } = require('nanoid');
const { activeRooms } = require('./socket/syncEngine');

app.post('/create-room', (req, res) => {
  try {
    const roomCode = nanoid(6).toUpperCase();
    activeRooms.set(roomCode, {
      isPlaying: false,
      currentTime: 0,
      playbackRate: 1,
      lastUpdated: Date.now(),
      users: new Map()
    });
    console.log(`Room created successfully at /create-room: ${roomCode}`);
    res.status(201).json({ roomCode, message: 'Room created successfully' });
  } catch (err) {
    console.error('Error creating room:', err.message);
    res.status(500).json({ error: 'Failed to create room', details: err.message });
  }
});

// Handle GET requests smoothly instead of crashing
app.get('/create-room', (req, res) => {
  res.status(405).json({ error: 'Method Not Allowed. Use POST to create a room via /create-room.' });
});

// Test routes
app.get('/', (req, res) => {
  res.status(200).json({ message: 'Backend running' });
});

app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'SyncWatch API is running' });
});

// Socket setup with global try-catch inside
io.on('connection', (socket) => {
  try {
    registerHandlers(io, socket);
  } catch (error) {
    console.error('Error setting up socket handlers:', error.message);
  }
});

// Global Error Handler Middleware to prevent crashes
app.use((err, req, res, next) => {
  console.error('Unhandled Global Error:', err.stack || err);
  if (!res.headersSent) {
    res.status(err.status || 500).json({
      error: 'Internal Server Error',
      message: err.message || 'An unexpected runtime error occurred'
    });
  }
});

const PORT = process.env.PORT || 10000;

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
