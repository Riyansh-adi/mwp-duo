# SyncWatch — Movie Watch Party Platform

A real-time watch party platform where multiple users join a room and watch movies in sync using local files. No screen sharing, no quality loss — only playback timestamps are synchronized over WebSockets.

---

## 1. Feature Breakdown

### MVP Features
| # | Feature | Description |
|---|---------|-------------|
| 1 | **Room Create/Join** | Generate a 6-char room code; join via code or shareable link |
| 2 | **Local File Load** | Users pick a local file (mp4/mkv/webm); file never leaves their machine |
| 3 | **Playback Sync** | Play, pause, seek propagate to all users via Socket.IO |
| 4 | **Shared Timeline** | Visual timeline shows current position; any user can seek |
| 5 | **In-Room Chat** | Real-time text chat inside the room |
| 6 | **User Presence** | See who's in the room with avatars/initials |

### Advanced Features (Post-MVP)
| # | Feature | Description |
|---|---------|-------------|
| 1 | **Host Controls** | Only host can control playback; toggle between shared/host mode |
| 2 | **Drift Auto-Correct** | Auto re-sync users whose playback drifts > 1 s from server time |
| 3 | **Buffering Awareness** | If any user is buffering, pause everyone until ready |
| 4 | **MongoDB Persistence** | Save room history, user nicknames, chat logs |
| 5 | **Basic Auth** | Optional room passwords; JWT-based identity |
| 6 | **Reactions / Emoji** | Floating emoji reactions during playback |

---

## 2. System Architecture

```mermaid
graph TD
    subgraph Client A
        A1[React App] -->|Socket.IO| WS[Socket.IO Server]
        A1 -->|HTTP| API[Express REST API]
        A1 -->|local file| VP1[HTML5 Video Player]
    end
    subgraph Client B
        B1[React App] -->|Socket.IO| WS
        B1 -->|HTTP| API
        B1 -->|local file| VP2[HTML5 Video Player]
    end
    WS -->|read/write| DB[(MongoDB)]
    API -->|read/write| DB
```

### Data Flow — Sync Event

```
User A clicks Play
  → Client A emits  socket("video:play", { currentTime })
  → Server receives, updates canonical state
  → Server broadcasts  socket("video:state-update", { isPlaying, currentTime, serverTimestamp })
  → Client B receives, sets video.currentTime & calls video.play()
```

> [!IMPORTANT]
> **Files never leave the user's device.** Only playback commands (play/pause/seek + timestamps) travel over the network.

---

## 3. Real-Time Sync Logic (Core)

This is the heart of SyncWatch. The server is the **single source of truth** for playback state.

### Server-Side Canonical State

```js
roomState = {
  isPlaying: false,
  currentTime: 0,        // seconds
  lastUpdated: Date.now() // server timestamp
}
```

### Calculating Accurate Current Time

```js
function getCanonicalTime(room) {
  if (!room.isPlaying) return room.currentTime;
  const elapsed = (Date.now() - room.lastUpdated) / 1000;
  return room.currentTime + elapsed;
}
```

When the server receives a play/pause/seek event it:
1. Computes `canonicalTime` using `getCanonicalTime()`
2. Updates `currentTime`, `isPlaying`, `lastUpdated`
3. Broadcasts the new state to **all** clients in the room

### Client-Side Sync

```js
socket.on("video:state-update", (state) => {
  const video = videoRef.current;
  const drift = Math.abs(video.currentTime - state.currentTime);

  // Re-sync only when drift exceeds threshold (avoid jitter)
  if (drift > 0.5) {
    video.currentTime = state.currentTime;
  }

  state.isPlaying ? video.play() : video.pause();
});
```

### Drift Auto-Correction

A client-side interval runs every **5 seconds**:

```js
setInterval(() => {
  socket.emit("sync:check", { clientTime: video.currentTime });
}, 5000);
```

The server responds with the canonical time. If drift > 1 s, the client hard-seeks to the correct position.

---

## 4. Database Schema (MongoDB)

### `rooms` Collection

```js
{
  _id: ObjectId,
  roomCode: "X7K9P2",          // unique 6-char code
  hostSocketId: "socket-abc",
  hostUserId: ObjectId,
  createdAt: ISODate,
  videoState: {
    isPlaying: false,
    currentTime: 0,
    lastUpdated: ISODate
  },
  settings: {
    hostOnlyControls: false,
    maxUsers: 10
  }
}
```

### `users` Collection

```js
{
  _id: ObjectId,
  nickname: "Adity",
  avatarColor: "#F13E93",
  roomCode: "X7K9P2",
  socketId: "socket-abc",
  isHost: true,
  joinedAt: ISODate,
  isOnline: true
}
```

### `messages` Collection

```js
{
  _id: ObjectId,
  roomCode: "X7K9P2",
  userId: ObjectId,
  nickname: "Adity",
  content: "This scene is amazing!",
  timestamp: ISODate
}
```

> [!NOTE]
> For the MVP, room state can be kept **in-memory** on the server (a simple `Map<roomCode, RoomState>`). MongoDB is used for persistence of chat history and user identity. Migrating room state to MongoDB is an advanced-phase task.

---

## 5. API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/rooms` | Create a new room → returns `{ roomCode }` |
| `GET`  | `/api/rooms/:code` | Get room info (exists?, user count) |
| `POST` | `/api/rooms/:code/join` | Join room → returns `{ userId, token? }` |
| `GET`  | `/api/rooms/:code/messages` | Get recent chat messages |
| `GET`  | `/api/health` | Server health check |

---

## 6. Socket Events Design

### Client → Server

| Event | Payload | Description |
|-------|---------|-------------|
| `room:join` | `{ roomCode, nickname }` | User joins a room |
| `room:leave` | `{ roomCode }` | User leaves |
| `video:play` | `{ currentTime }` | User clicks play |
| `video:pause` | `{ currentTime }` | User clicks pause |
| `video:seek` | `{ currentTime }` | User seeks to a new position |
| `sync:check` | `{ clientTime }` | Client sends its current time for drift check |
| `chat:message` | `{ content }` | User sends a chat message |

### Server → Client

| Event | Payload | Description |
|-------|---------|-------------|
| `room:state` | `{ videoState, users, settings }` | Full room state (on join / reconnect) |
| `room:user-joined` | `{ user }` | A new user joined |
| `room:user-left` | `{ userId }` | A user left |
| `room:host-changed` | `{ newHostId }` | Host transferred |
| `video:state-update` | `{ isPlaying, currentTime, lastUpdated }` | Canonical playback state |
| `sync:correction` | `{ canonicalTime }` | Server correction for drift |
| `chat:new-message` | `{ userId, nickname, content, timestamp }` | New chat message |

### Lifecycle

```mermaid
sequenceDiagram
    participant C1 as Client A
    participant S as Server
    participant C2 as Client B

    C1->>S: room:join { roomCode, nickname }
    S-->>C1: room:state { videoState, users }
    S-->>C2: room:user-joined { user }

    C1->>S: video:play { currentTime: 42.3 }
    S-->>C1: video:state-update { isPlaying:true, currentTime:42.3 }
    S-->>C2: video:state-update { isPlaying:true, currentTime:42.3 }

    Note over C2: Client B sets video.currentTime=42.3,<br/>calls video.play()

    C2->>S: sync:check { clientTime: 44.1 }
    S-->>C2: sync:correction { canonicalTime: 44.5 }
    Note over C2: drift 0.4s < 1s → ignored

    C1->>S: video:seek { currentTime: 120 }
    S-->>C1: video:state-update { currentTime:120 }
    S-->>C2: video:state-update { currentTime:120 }
```

---

## 7. Folder Structure

```
syncwatch/
├── client/                         # React frontend
│   ├── public/
│   │   ├── index.html
│   │   └── favicon.ico
│   ├── src/
│   │   ├── assets/                 # static images / icons
│   │   ├── components/
│   │   │   ├── ChatPanel.jsx
│   │   │   ├── ChatMessage.jsx
│   │   │   ├── VideoPlayer.jsx
│   │   │   ├── PlayerControls.jsx
│   │   │   ├── UserList.jsx
│   │   │   ├── UserAvatar.jsx
│   │   │   ├── RoomHeader.jsx
│   │   │   └── FileSelector.jsx
│   │   ├── pages/
│   │   │   ├── Home.jsx            # landing / create-join
│   │   │   └── Room.jsx            # watch party room
│   │   ├── hooks/
│   │   │   ├── useSocket.js
│   │   │   └── useVideoSync.js
│   │   ├── context/
│   │   │   └── RoomContext.jsx
│   │   ├── utils/
│   │   │   └── helpers.js
│   │   ├── App.jsx
│   │   ├── App.css
│   │   ├── index.js
│   │   └── index.css
│   ├── package.json
│   └── .env.example
│
├── server/                         # Node.js backend
│   ├── src/
│   │   ├── config/
│   │   │   └── db.js               # MongoDB connection
│   │   ├── models/
│   │   │   ├── Room.js
│   │   │   ├── User.js
│   │   │   └── Message.js
│   │   ├── routes/
│   │   │   ├── roomRoutes.js
│   │   │   └── healthRoutes.js
│   │   ├── socket/
│   │   │   ├── handlers.js         # all socket event handlers
│   │   │   └── syncEngine.js       # canonical time + drift logic
│   │   ├── middleware/
│   │   │   └── errorHandler.js
│   │   └── server.js               # Express + Socket.IO entry
│   ├── package.json
│   ├── .env.example
│   └── render.yaml
│
├── .gitignore
└── README.md
```

---

## 8. Step-by-Step Development Plan

### Phase 1 — Scaffold (Day 1)
1. `npx create-react-app client` (or Vite for speed)
2. `npm init -y` inside `server/`
3. Install deps: `express`, `socket.io`, `mongoose`, `cors`, `dotenv`, `nanoid`
4. Set up basic Express server with CORS + Socket.IO
5. Connect MongoDB via Mongoose
6. Create Mongoose models (`Room`, `User`, `Message`)

### Phase 2 — Room System (Day 1–2)
7. REST routes: `POST /api/rooms`, `GET /api/rooms/:code`, `POST /api/rooms/:code/join`
8. Socket: `room:join`, `room:leave`, `room:user-joined`, `room:user-left`
9. In-memory room map + MongoDB persistence
10. Host assignment + auto-transfer on disconnect

### Phase 3 — Video Sync Engine (Day 2–3)
11. Server-side `syncEngine.js` with `getCanonicalTime()`
12. Socket events: `video:play`, `video:pause`, `video:seek` → `video:state-update`
13. Client `useVideoSync` hook wiring HTML5 `<video>` events to socket
14. Drift check interval (every 5 s) with `sync:check` / `sync:correction`
15. Full state sync on join / reconnect via `room:state`

### Phase 4 — Chat (Day 3)
16. Socket events: `chat:message` → `chat:new-message`
17. Persist messages in MongoDB
18. `ChatPanel` + `ChatMessage` components
19. Auto-scroll, timestamp display

### Phase 5 — UI / Styling (Day 3–4)
20. Apply custom palette (#F13E93, #F891BB, #F9D0CD, #FAFFCB)
21. Landing page: hero, create/join room, nickname input
22. Room page: video player (left), chat panel (right), user list (top bar)
23. Responsive layout for mobile (stack vertically)
24. Micro-animations: button hovers, chat slide-in, user join pulse

### Phase 6 — Polish & Deploy (Day 4–5)
25. Error handling: disconnects, room-not-found, full rooms
26. `.env` files for MongoDB URI + frontend socket URL
27. Deploy backend to Render (see §9)
28. Deploy frontend to Vercel (see §9)
29. End-to-end test across real network

---

## 9. Deployment Steps

### Backend → Render

1. Push `server/` to GitHub repo
2. Create new **Web Service** on [render.com](https://render.com)
3. Connect your repo, set root directory to `server/`
4. Build command: `npm install`
5. Start command: `node src/server.js`
6. Environment variables:
   ```
   MONGODB_URI=mongodb+srv://<user>:<pass>@cluster.mongodb.net/syncwatch
   PORT=10000
   CLIENT_URL=https://syncwatch.vercel.app
   ```
7. Deploy — Render will give you a URL like `https://syncwatch-api.onrender.com`

### Frontend → Vercel

1. Push `client/` to GitHub repo
2. Import project on [vercel.com](https://vercel.com)
3. Framework preset: **Create React App** (or Vite)
4. Root directory: `client/`
5. Environment variables:
   ```
   REACT_APP_SERVER_URL=https://syncwatch-api.onrender.com
   ```
6. Deploy — Vercel gives you `https://syncwatch.vercel.app`

> [!TIP]
> Add a `vercel.json` with rewrites so React Router works on refresh:
> ```json
> { "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }
> ```

---

## Proposed Changes

### Backend Server Component

Server-authoritative Socket.IO server managing all room state, video synchronization, chat, and user management with MongoDB persistence.

#### [NEW] [package.json](file:///d:/project/movie%20watch%20party%20duo/server/package.json)
Dependencies: express, socket.io, mongoose, cors, dotenv, nanoid.

#### [NEW] [server.js](file:///d:/project/movie%20watch%20party%20duo/server/src/server.js)
Express + Socket.IO entry point with CORS, MongoDB connection, and route/socket registration.

#### [NEW] [db.js](file:///d:/project/movie%20watch%20party%20duo/server/src/config/db.js)
MongoDB connection via Mongoose.

#### [NEW] [Room.js](file:///d:/project/movie%20watch%20party%20duo/server/src/models/Room.js)
#### [NEW] [User.js](file:///d:/project/movie%20watch%20party%20duo/server/src/models/User.js)
#### [NEW] [Message.js](file:///d:/project/movie%20watch%20party%20duo/server/src/models/Message.js)
Mongoose schemas for rooms, users, and chat messages.

#### [NEW] [roomRoutes.js](file:///d:/project/movie%20watch%20party%20duo/server/src/routes/roomRoutes.js)
REST API: create room, get room, join room.

#### [NEW] [handlers.js](file:///d:/project/movie%20watch%20party%20duo/server/src/socket/handlers.js)
All Socket.IO event handlers: room join/leave, video play/pause/seek, chat messages.

#### [NEW] [syncEngine.js](file:///d:/project/movie%20watch%20party%20duo/server/src/socket/syncEngine.js)
Canonical time calculation, drift detection, and state broadcast logic.

---

### Frontend React Component

React SPA with local file loading, synced HTML5 video player, real-time chat, and room management.

#### [NEW] [package.json](file:///d:/project/movie%20watch%20party%20duo/client/package.json)
Dependencies: react, react-router-dom, socket.io-client, react-icons.

#### [NEW] [App.jsx](file:///d:/project/movie%20watch%20party%20duo/client/src/App.jsx)
Router setup: `/` → Home, `/room/:roomCode` → Room.

#### [NEW] [Home.jsx](file:///d:/project/movie%20watch%20party%20duo/client/src/pages/Home.jsx)
Landing page: create room, join room, enter nickname.

#### [NEW] [Room.jsx](file:///d:/project/movie%20watch%20party%20duo/client/src/pages/Room.jsx)
Main room page: video player + chat + user list.

#### [NEW] [VideoPlayer.jsx](file:///d:/project/movie%20watch%20party%20duo/client/src/components/VideoPlayer.jsx)
HTML5 video element, local file selector, sync integration.

#### [NEW] [ChatPanel.jsx](file:///d:/project/movie%20watch%20party%20duo/client/src/components/ChatPanel.jsx)
Real-time chat with auto-scroll and timestamps.

#### [NEW] [useSocket.js](file:///d:/project/movie%20watch%20party%20duo/client/src/hooks/useSocket.js)
Socket.IO connection management hook.

#### [NEW] [useVideoSync.js](file:///d:/project/movie%20watch%20party%20duo/client/src/hooks/useVideoSync.js)
Video synchronization hook: wires HTML5 video events to socket events with drift correction.

#### [NEW] [index.css](file:///d:/project/movie%20watch%20party%20duo/client/src/index.css)
Global styles using #F13E93, #F891BB, #F9D0CD, #FAFFCB palette with modern gradients and animations.

---

### Project Root

#### [NEW] [README.md](file:///d:/project/movie%20watch%20party%20duo/README.md)
Project overview, setup instructions, architecture diagram, deployment guide.

#### [NEW] [.gitignore](file:///d:/project/movie%20watch%20party%20duo/.gitignore)
Standard Node + React ignores.

---

## Verification Plan

### Browser-Based Integration Test

Since this is a fresh project with no existing test framework, the primary verification is **multi-tab browser testing**:

1. Start the backend:
   ```bash
   cd d:/project/movie\ watch\ party\ duo/server
   npm install && node src/server.js
   ```
2. Start the frontend:
   ```bash
   cd d:/project/movie\ watch\ party\ duo/client
   npm install && npm start
   ```
3. Open **Tab A** at `http://localhost:3000` → create a room, load a local video file
4. Open **Tab B** at `http://localhost:3000` → join the same room code, load the same video file
5. Test scenarios:
   - **Play** in Tab A → Tab B video starts
   - **Pause** in Tab A → Tab B video pauses
   - **Seek** to 1:30 in Tab B → Tab A jumps to 1:30
   - **Send chat message** in Tab A → appears in Tab B
   - **Close Tab A** → host transfers to Tab B
   - **Reopen Tab A** → rejoins, syncs to current playback position

### Manual Verification (User)

- Verify the landing page renders the custom palette and looks clean on desktop and mobile (Chrome DevTools responsive mode)
- Verify room codes are generated and shareable links work
- Verify video plays without quality loss (it's a local file!)
