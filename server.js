const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const { createUser, verifyUser } = require('./store');

const app = express();
const server = http.createServer(app);

const sessionMiddleware = session({
  secret: process.env.SESSION_SECRET || 'chat-app-secret-change-in-production',
  resave: false,
  saveUninitialized: false,
  name: 'chat.sid',
  cookie: {
    httpOnly: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    sameSite: 'lax',
  },
});

app.use(express.json());
app.use(cookieParser());
app.use(sessionMiddleware);
app.use(express.static(path.join(__dirname, 'public')));

function requireAuth(req, res, next) {
  if (req.session && req.session.user) return next();
  return res.status(401).json({ error: 'Not authenticated' });
}

app.get('/auth/me', (req, res) => {
  if (req.session && req.session.user) {
    return res.json({ user: req.session.user });
  }
  return res.status(401).json({ error: 'Not authenticated' });
});

app.post('/auth/signup', async (req, res) => {
  const { username, password } = req.body || {};
  const result = await createUser(username, password);
  if (!result.ok) {
    return res.status(400).json({ error: result.error });
  }
  req.session.user = result.user;
  return res.json({ user: result.user });
});

app.post('/auth/login', async (req, res) => {
  const { username, password } = req.body || {};
  const result = await verifyUser(username, password);
  if (!result.ok) {
    return res.status(401).json({ error: result.error });
  }
  req.session.user = result.user;
  return res.json({ user: result.user });
});

app.post('/auth/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ ok: true });
  });
});

const io = new Server(server);

io.use((socket, next) => {
  const req = socket.request;
  const res = { end: () => {} };
  cookieParser()(req, res, () => {
    sessionMiddleware(req, res, () => {
      if (req.session && req.session.user) {
        socket.handshake.session = req.session;
        socket.handshake.user = req.session.user;
        return next();
      }
      next(new Error('Unauthorized'));
    });
  });
});

const online = new Map();

io.on('connection', (socket) => {
  const user = socket.handshake.user;
  const username = user.username;
  online.set(socket.id, { id: socket.id, username });
  socket.username = username;

  socket.broadcast.emit('user_joined', { username });
  socket.emit('user_list', Array.from(online.values()));
  io.emit('user_list', Array.from(online.values()));

  socket.on('chat_message', (msg) => {
    const u = online.get(socket.id);
    const name = u ? u.username : 'Anonymous';
    if (msg && typeof msg === 'string' && msg.trim()) {
      io.emit('chat_message', {
        username: name,
        text: msg.trim().slice(0, 2000),
        id: socket.id,
      });
    }
  });

  socket.on('typing', () => {
    const u = online.get(socket.id);
    if (u) socket.broadcast.emit('typing', { username: u.username });
  });

  socket.on('stop_typing', () => {
    const u = online.get(socket.id);
    if (u) socket.broadcast.emit('stop_typing', { username: u.username });
  });

  socket.on('disconnect', () => {
    const u = online.get(socket.id);
    if (u) {
      socket.broadcast.emit('user_left', { username: u.username });
      online.delete(socket.id);
      io.emit('user_list', Array.from(online.values()));
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Chat server running at http://localhost:${PORT}`);
});
