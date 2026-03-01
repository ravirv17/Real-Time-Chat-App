const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const multer = require('multer');
const { createUser, verifyUser } = require('./store');

const app = express();
const server = http.createServer(app);

const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, uploadsDir),
  filename: (_, file, cb) => {
    const ext = (file.mimetype.match(/\/(\w+)$/) || ['', 'png'])[1];
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_, file, cb) => {
    const ok = /^image\/(jpeg|png|gif|webp)$/i.test(file.mimetype);
    cb(null, ok);
  },
});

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
app.use('/uploads', express.static(uploadsDir));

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

app.post('/upload', (req, res, next) => {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  upload.single('image')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'Image too large (max 5MB)' });
      return res.status(400).json({ error: 'Invalid image' });
    }
    if (!req.file) return res.status(400).json({ error: 'No image provided' });
    res.json({ url: `/uploads/${req.file.filename}` });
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

  socket.on('chat_message', (payload) => {
    const u = online.get(socket.id);
    const name = u ? u.username : 'Anonymous';
    const text = typeof payload === 'string' ? payload : (payload?.text || '');
    const image = typeof payload === 'object' && payload?.image ? payload.image : null;
    const hasContent = (text && text.trim()) || image;
    if (!hasContent) return;
    io.emit('chat_message', {
      username: name,
      text: text ? text.trim().slice(0, 2000) : '',
      image: image || null,
      id: socket.id,
    });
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
