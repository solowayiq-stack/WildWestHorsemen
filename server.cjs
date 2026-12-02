const { createServer } = require('http');
const { Server } = require('socket.io');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3001;
const MAX_PLAYERS = 5;
const DIST_DIR = path.join(__dirname, 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.wasm': 'application/wasm',
  '.hdr': 'application/octet-stream',
  '.ktx': 'application/octet-stream',
  '.ktx2': 'application/octet-stream'
};

function sendFile(req, res, filePath) {
  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    const contentType = MIME_TYPES[path.extname(filePath).toLowerCase()]
      || 'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stats.size,
      'Cache-Control': path.basename(filePath) === 'index.html'
        ? 'no-cache'
        : 'public, max-age=31536000, immutable'
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    fs.createReadStream(filePath).pipe(res);
  });
}

const httpServer = createServer((req, res) => {
  if (req.url && req.url.startsWith('/socket.io/')) return;

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method not allowed');
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400);
    res.end('Bad request');
    return;
  }

  if (pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('ok');
    return;
  }

  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Build folder not found. Run npm run build first.');
    return;
  }

  const safePath = path.resolve(DIST_DIR, `.${pathname}`);
  if (!safePath.startsWith(DIST_DIR + path.sep) && safePath !== DIST_DIR) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (pathname === '/') {
    sendFile(req, res, path.join(DIST_DIR, 'index.html'));
    return;
  }

  fs.stat(safePath, (err, stats) => {
    if (!err && stats.isFile()) {
      sendFile(req, res, safePath);
      return;
    }

    // Client-side routes fall back to the Vite entry page.
    if (!path.extname(pathname)) {
      sendFile(req, res, path.join(DIST_DIR, 'index.html'));
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  });
});

const io = new Server(httpServer, {
  cors: { origin: '*' },
  maxHttpBufferSize: 1e5
});

function cleanName(value) {
  return String(value || 'Cowboy')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 18) || 'Cowboy';
}

io.on('connection', (socket) => {
  socket.on('joinRoom', (data = {}, callback = () => {}) => {
    const room = String(data.room || 'wild-west')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 24) || 'wild-west';

    const members = io.sockets.adapter.rooms.get(room);

    if (members && members.size >= MAX_PLAYERS) {
      callback({ ok: false, error: 'ROOM_FULL' });
      return;
    }

    const player = {
      id: socket.id,
      name: cleanName(data.name),
      character: 'sheriff',
      horse: 'western-horse',
      playerPosition: { x: 0, y: 0, z: 0 },
      playerRotation: 0,
      horsePosition: { x: 3, y: 0, z: 4 },
      horseRotation: 0,
      isRiding: false,
      position: { x: 0, y: 0, z: 0 },
      rotation: 0
    };

    socket.data.room = room;
    socket.data.player = player;
    socket.join(room);

    const existing = [...(members || [])]
      .filter(id => id !== socket.id)
      .map(id => {
        const s = io.sockets.sockets.get(id);
        return s ? s.data.player : null;
      })
      .filter(Boolean);

    callback({
      ok: true,
      id: socket.id,
      room,
      players: existing
    });

    socket.to(room).emit('playerJoined', player);
    console.log(`${player.name} joined ${room}`);
  });

  socket.on('playerMove', (data = {}) => {
    const room = socket.data.room;
    const player = socket.data.player;
    if (!room || !player) return;

    function safePosition(value, fallback) {
      const x = Number(value?.x);
      const y = Number(value?.y);
      const z = Number(value?.z);
      if (![x, y, z].every(Number.isFinite)) return fallback;
      return {
        x: Math.max(-10000, Math.min(10000, x)),
        y: Math.max(-100, Math.min(1000, y)),
        z: Math.max(-10000, Math.min(10000, z))
      };
    }

    const oldPlayer = player.playerPosition || player.position;
    const oldHorse = player.horsePosition || oldPlayer;

    player.playerPosition = safePosition(
      data.playerPosition || data.position ||
      { x: data.x, y: data.y, z: data.z },
      oldPlayer
    );

    player.horsePosition = safePosition(data.horsePosition, oldHorse);

    const playerRotation = Number(data.playerRotation ?? data.rotation ?? 0);
    const horseRotation = Number(data.horseRotation ?? data.rotation ?? 0);

    if (!Number.isFinite(playerRotation) || !Number.isFinite(horseRotation)) return;

    player.playerRotation = playerRotation;
    player.horseRotation = horseRotation;
    player.isRiding = Boolean(data.isRiding);

    player.position = player.playerPosition;
    player.rotation = player.playerRotation;

    socket.to(room).volatile.emit('playerMoved', {
      id: socket.id,
      name: player.name,
      playerPosition: player.playerPosition,
      playerRotation: player.playerRotation,
      horsePosition: player.horsePosition,
      horseRotation: player.horseRotation,
      isRiding: player.isRiding
    });
  });

  socket.on('ww:ping', (sentAt) => {
    if (!socket.data.room) return;
    socket.emit('ww:pong', Number(sentAt) || 0);
  });

  socket.on('chatMessage', (data = {}) => {
    const room = socket.data.room;
    const player = socket.data.player;
    if (!room || !player) return;

    const message = String(data.message || '').trim().slice(0, 300);
    if (!message) return;

    io.to(room).emit('chatMessage', {
      id: socket.id,
      name: player.name,
      message,
      time: Date.now()
    });
  });

  socket.on('voiceSignal', (data = {}) => {
    const room = socket.data.room;
    if (!room) return;

    const target = data.target;
    const signal = data.signal;

    if (!signal || typeof signal !== 'object') return;

    if (target && io.sockets.sockets.has(target)) {
      const recipient = io.sockets.sockets.get(target);
      if (recipient.data.room === room) {
        recipient.emit('voiceSignal', {
          from: socket.id,
          signal
        });
      }
    } else {
      socket.to(room).emit('voiceSignal', {
        from: socket.id,
        signal
      });
    }
  });

  socket.on('disconnect', () => {
    const room = socket.data.room;
    const player = socket.data.player;

    if (room && player) {
      socket.to(room).emit('playerLeft', {
        id: socket.id,
        name: player.name
      });
      console.log(`${player.name} left ${room}`);
    }
  });
});

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Wild West server running on port ${PORT}`);
  console.log(`Room capacity: ${MAX_PLAYERS}`);
});
