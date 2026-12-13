const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, '..', 'client')));

const MAX_PLAYERS = 10;
const COLORS = [
  0xe53935, 0x1e88e5, 0x8e24aa, 0x00acc1, 0xfdd835,
  0xf4511e, 0x6d4c41, 0xec407a, 0x43a047, 0x546e7a
];

const players = {};
let nextNumber = 1;

function sendCount() {
  io.emit('playerCount', Object.keys(players).length);
}

function cleanNumber(v, limit) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return Math.max(-limit, Math.min(limit, v));
}

io.on('connection', (socket) => {
  if (Object.keys(players).length >= MAX_PLAYERS) {
    socket.emit('full');
    socket.disconnect(true);
    return;
  }

  const number = nextNumber++;
  players[socket.id] = {
    id: socket.id,
    name: 'Player ' + number,
    color: COLORS[(number - 1) % COLORS.length],
    x: (Math.random() - 0.5) * 10,
    z: 5 + Math.random() * 5,
    ry: 0
  };
  console.log('Player joined:', players[socket.id].name);

  // नए खिलाड़ी को उसकी id और सबकी जानकारी दो
  socket.emit('init', { id: socket.id, players: players });
  // बाकी सबको बताओ कि नया खिलाड़ी आया
  socket.broadcast.emit('playerJoined', players[socket.id]);
  sendCount();

  socket.on('move', (data) => {
    const p = players[socket.id];
    if (!p || !data) return;
    const x = cleanNumber(data.x, 190);
    const z = cleanNumber(data.z, 190);
    const ry = cleanNumber(data.ry, 10);
    if (x === null || z === null || ry === null) return;
    p.x = x;
    p.z = z;
    p.ry = ry;
    socket.broadcast.emit('playerMoved', { id: p.id, x: x, z: z, ry: ry });
  });

  socket.on('disconnect', () => {
    if (players[socket.id]) {
      console.log('Player left:', players[socket.id].name);
      delete players[socket.id];
      io.emit('playerLeft', socket.id);
      sendCount();
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log('MEHTA BATTLEGROUND server running on port', PORT);
});
