const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
require('dotenv').config();
const connectDB = require('./config/db');

// Connect to database
connectDB();

const roomRoutes = require('./routes/roomRoutes');
const registerHandlers = require('./socket/handlers');

const app = express();
const server = http.createServer(app);

// Keep permissive CORS for watch parties
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

app.use(cors());
app.use(express.json());

// Routes
app.use('/api/rooms', roomRoutes);

app.get('/api/health', (req, res) => {
  res.send('SyncWatch API is running');
});

// Socket setup
io.on('connection', (socket) => {
  registerHandlers(io, socket);
});

const PORT = process.env.PORT || 10000;

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
