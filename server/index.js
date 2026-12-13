const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, '..', 'client')));

const MAX_PLAYERS = 10;
const MIN_TO_START = 2;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const COLORS = [
  0xe53935, 0x1e88e5, 0x8e24aa, 0x00acc1, 0xfdd835,
  0xf4511e, 0x6d4c41, 0xec407a, 0x43a047, 0x546e7a
];

const rooms = {};          // code -> { code, hostId, started, players: {} }
const roomOf = {};         // socket.id -> code

function makeCode() {
  let code = '';
  do {
    code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
  } while (rooms[code]);
  return code;
}

function cleanName(v) {
  if (typeof v !== 'string') return '';
  return v.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 12);
}

function cleanNumber(v, limit) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return Math.max(-limit, Math.min(limit, v));
}

function freeColor(room) {
  const used = Object.values(room.players).map((p) => p.color);
  for (const c of COLORS) {
    if (!used.includes(c)) return c;
  }
  return COLORS[0];
}

function lobbyInfo(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    started: room.started,
    min: MIN_TO_START,
    max: MAX_PLAYERS,
    players: Object.values(room.players).map((p) => ({
      id: p.id, name: p.name, color: p.color
    }))
  };
}

function sendLobby(room) {
  io.to(room.code).emit('lobbyUpdate', lobbyInfo(room));
}

function addPlayer(socket, room, name) {
  room.players[socket.id] = {
    id: socket.id,
    name: name,
    color: freeColor(room),
    x: 0,
    z: 5,
    ry: 0
  };
  roomOf[socket.id] = room.code;
  socket.join(room.code);
  socket.emit('roomJoined', { id: socket.id, lobby: lobbyInfo(room) });
  sendLobby(room);
}

function removePlayer(socket) {
  const code = roomOf[socket.id];
  if (!code) return;
  const room = rooms[code];
  delete roomOf[socket.id];
  socket.leave(code);
  if (!room) return;
  delete room.players[socket.id];
  const ids = Object.keys(room.players);
  if (ids.length === 0) {
    delete rooms[code];
    return;
  }
  if (room.hostId === socket.id) room.hostId = ids[0];
  io.to(code).emit('playerLeft', socket.id);
  sendLobby(room);
}

io.on('connection', (socket) => {
  console.log('Connected:', socket.id);

  socket.on('createRoom', (data) => {
    if (roomOf[socket.id]) return;
    const name = cleanName(data && data.name) || 'Player';
    const code = makeCode();
    const room = { code: code, hostId: socket.id, started: false, players: {} };
    rooms[code] = room;
    addPlayer(socket, room, name);
    console.log('Room created:', code, 'by', name);
  });

  socket.on('joinRoom', (data) => {
    if (roomOf[socket.id]) return;
    const name = cleanName(data && data.name) || 'Player';
    const code = String((data && data.code) || '').toUpperCase().trim();
    const room = rooms[code];
    if (!room) { socket.emit('errorMsg', 'कमरा नहीं मिला। कोड जाँचो।'); return; }
    if (room.started) { socket.emit('errorMsg', 'इस कमरे में मैच शुरू हो चुका है।'); return; }
    if (Object.keys(room.players).length >= MAX_PLAYERS) {
      socket.emit('errorMsg', 'कमरा भरा है (10 खिलाड़ी)।');
      return;
    }
    addPlayer(socket, room, name);
    console.log('Joined room:', code, name);
  });

  socket.on('startGame', () => {
    const room = rooms[roomOf[socket.id]];
    if (!room || room.started) return;
    if (room.hostId !== socket.id) return;
    const ids = Object.keys(room.players);
    if (ids.length < MIN_TO_START) {
      socket.emit('errorMsg', 'शुरू करने के लिए कम से कम 2 खिलाड़ी चाहिए।');
      return;
    }
    room.started = true;
    ids.forEach((id, i) => {
      const a = (i / ids.length) * Math.PI * 2;
      room.players[id].x = Math.cos(a) * 6;
      room.players[id].z = 5 + Math.sin(a) * 6;
      room.players[id].ry = 0;
    });
    io.to(room.code).emit('gameStarted', { players: room.players });
    console.log('Game started in room', room.code);
  });

  socket.on('move', (data) => {
    const room = rooms[roomOf[socket.id]];
    if (!room || !room.started || !data) return;
    const p = room.players[socket.id];
    if (!p) return;
    const x = cleanNumber(data.x, 190);
    const z = cleanNumber(data.z, 190);
    const ry = cleanNumber(data.ry, 10);
    if (x === null || z === null || ry === null) return;
    p.x = x;
    p.z = z;
    p.ry = ry;
    socket.to(room.code).emit('playerMoved', { id: p.id, x: x, z: z, ry: ry });
  });

  socket.on('leaveRoom', () => { removePlayer(socket); });
  socket.on('disconnect', () => { removePlayer(socket); });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log('MEHTA BATTLEGROUND server running on port', PORT);
});
