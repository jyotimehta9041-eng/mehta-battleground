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

// ---------- हथियार के नियम ----------
const MAX_HP = 100;
const MAG = 30;          // एक मैगज़ीन में गोलियाँ
const DAMAGE = 20;       // एक गोली का नुकसान
const RANGE = 80;        // मीटर
const FIRE_GAP = 220;    // दो गोलियों के बीच कम से कम इतने मिलीसेकंड
const RELOAD_MS = 1500;
const HIT_R = 0.7;       // खिलाड़ी का आकार (गोली लगने का घेरा)

// इमारतें (client/main.js वाली ही)
const BUILDINGS = [
  { x: 20, z: -20, w: 10, d: 8 },
  { x: -25, z: -35, w: 12, d: 10 },
  { x: 30, z: 25, w: 9, d: 9 },
  { x: -30, z: 20, w: 11, d: 8 },
  { x: 45, z: -50, w: 14, d: 10 },
  { x: -50, z: -10, w: 8, d: 12 }
];

const rooms = {};          // code -> { code, hostId, started, over, players: {} }
const roomOf = {};         // socket.id -> code
const timers = {};         // socket.id -> reload timer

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

// खिलाड़ियों की जानकारी जो सबको भेजी जा सकती है
function publicPlayers(room) {
  const out = {};
  for (const id in room.players) {
    const p = room.players[id];
    out[id] = {
      id: p.id, name: p.name, color: p.color,
      x: p.x, z: p.z, ry: p.ry, hp: p.hp
    };
  }
  return out;
}

function resetStats(p) {
  p.hp = MAX_HP;
  p.ammo = MAG;
  p.alive = true;
  p.reloading = false;
  p.lastShot = 0;
  clearTimeout(timers[p.id]);
  delete timers[p.id];
}

function addPlayer(socket, room, name) {
  room.players[socket.id] = {
    id: socket.id,
    name: name,
    color: freeColor(room),
    x: 0,
    z: 5,
    ry: 0,
    hp: MAX_HP,
    ammo: MAG,
    alive: true,
    reloading: false,
    lastShot: 0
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
  clearTimeout(timers[socket.id]);
  delete timers[socket.id];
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
  checkWin(room);
}

// ---------- गोली की गणित (सिर्फ ज़मीन पर, x-z सतह) ----------
// किरण और इमारत के डिब्बे का मेल: कितनी दूरी पर टकराई (नहीं टकराई तो Infinity)
function rayBox(ox, oz, dx, dz, b) {
  const minX = b.x - b.w / 2, maxX = b.x + b.w / 2;
  const minZ = b.z - b.d / 2, maxZ = b.z + b.d / 2;
  let tmin = 0;
  let tmax = Infinity;

  if (Math.abs(dx) < 1e-9) {
    if (ox < minX || ox > maxX) return Infinity;
  } else {
    let t1 = (minX - ox) / dx;
    let t2 = (maxX - ox) / dx;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
  }

  if (Math.abs(dz) < 1e-9) {
    if (oz < minZ || oz > maxZ) return Infinity;
  } else {
    let t1 = (minZ - oz) / dz;
    let t2 = (maxZ - oz) / dz;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
  }

  if (tmin > tmax) return Infinity;
  return tmin;
}

function startReload(room, p) {
  if (p.reloading || p.ammo >= MAG || !p.alive) return;
  p.reloading = true;
  io.to(p.id).emit('ammo', { ammo: p.ammo, reloading: true });
  clearTimeout(timers[p.id]);
  timers[p.id] = setTimeout(() => {
    delete timers[p.id];
    if (room.players[p.id] !== p) return;
    p.ammo = MAG;
    p.reloading = false;
    io.to(p.id).emit('ammo', { ammo: p.ammo, reloading: false });
  }, RELOAD_MS);
}

// जीत की जाँच: जब एक या कोई भी जीवित न बचे
function checkWin(room) {
  if (!room.started || room.over) return;
  const alive = Object.values(room.players).filter((p) => p.alive);
  if (alive.length > 1) return;
  room.over = true;
  const w = alive[0] || null;
  io.to(room.code).emit('gameOver', {
    winnerId: w ? w.id : null,
    winnerName: w ? w.name : ''
  });
  console.log('Game over in room', room.code, 'winner:', w ? w.name : 'none');

  setTimeout(() => {
    if (rooms[room.code] !== room) return;
    room.started = false;
    room.over = false;
    Object.values(room.players).forEach(resetStats);
    io.to(room.code).emit('lobbyReset', { lobby: lobbyInfo(room) });
  }, 7000);
}

io.on('connection', (socket) => {
  console.log('Connected:', socket.id);

  socket.on('createRoom', (data) => {
    if (roomOf[socket.id]) return;
    const name = cleanName(data && data.name) || 'Player';
    const code = makeCode();
    const room = { code: code, hostId: socket.id, started: false, over: false, players: {} };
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
    room.over = false;
    ids.forEach((id, i) => {
      const p = room.players[id];
      resetStats(p);
      const a = (i / ids.length) * Math.PI * 2;
      p.x = Math.cos(a) * 6;
      p.z = 5 + Math.sin(a) * 6;
      p.ry = 0;
    });
    io.to(room.code).emit('gameStarted', { players: publicPlayers(room) });
    console.log('Game started in room', room.code);
  });

  socket.on('move', (data) => {
    const room = rooms[roomOf[socket.id]];
    if (!room || !room.started || !data) return;
    const p = room.players[socket.id];
    if (!p || !p.alive) return;
    const x = cleanNumber(data.x, 190);
    const z = cleanNumber(data.z, 190);
    const ry = cleanNumber(data.ry, 10);
    if (x === null || z === null || ry === null) return;
    p.x = x;
    p.z = z;
    p.ry = ry;
    socket.to(room.code).emit('playerMoved', { id: p.id, x: x, z: z, ry: ry });
  });

  socket.on('shoot', (data) => {
    const room = rooms[roomOf[socket.id]];
    if (!room || !room.started || room.over) return;
    const p = room.players[socket.id];
    if (!p || !p.alive || p.reloading) return;

    const now = Date.now();
    if (now - p.lastShot < FIRE_GAP) return;

    const aim = cleanNumber(data && data.aim, 1000);
    if (aim === null) return;

    if (p.ammo <= 0) { startReload(room, p); return; }

    p.lastShot = now;
    p.ammo--;

    // निशाने की दिशा (कैमरा जिधर देखता है)
    const dx = -Math.sin(aim);
    const dz = -Math.cos(aim);

    // सबसे पास की इमारत जो रास्ता रोके
    let wall = Infinity;
    for (const b of BUILDINGS) {
      wall = Math.min(wall, rayBox(p.x, p.z, dx, dz, b));
    }
    const maxT = Math.min(RANGE, wall);

    // सबसे पास का खिलाड़ी जिसे गोली लगे
    let best = null;
    let bestT = maxT;
    for (const id in room.players) {
      const q = room.players[id];
      if (q.id === p.id || !q.alive) continue;
      const rx = q.x - p.x;
      const rz = q.z - p.z;
      const along = rx * dx + rz * dz;
      if (along < 0 || along > bestT) continue;
      const side = Math.abs(rx * dz - rz * dx);
      if (side < HIT_R) {
        best = q;
        bestT = along;
      }
    }

    const len = best ? bestT : maxT;
    io.to(room.code).emit('shot', { id: p.id, x: p.x, z: p.z, dx: dx, dz: dz, len: len });

    if (best) {
      best.hp -= DAMAGE;
      if (best.hp <= 0) { best.hp = 0; best.alive = false; }
      io.to(room.code).emit('hpUpdate', { id: best.id, hp: best.hp, by: p.id });
      if (!best.alive) {
        io.to(room.code).emit('playerDied', {
          id: best.id, name: best.name, by: p.id, byName: p.name
        });
        checkWin(room);
      }
    }

    socket.emit('ammo', { ammo: p.ammo, reloading: p.reloading });
    if (p.ammo <= 0) startReload(room, p);
  });

  socket.on('reload', () => {
    const room = rooms[roomOf[socket.id]];
    if (!room || !room.started) return;
    const p = room.players[socket.id];
    if (!p) return;
    startReload(room, p);
  });

  socket.on('leaveRoom', () => { removePlayer(socket); });
  socket.on('disconnect', () => { removePlayer(socket); });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log('MEHTA BATTLEGROUND server running on port', PORT);
});
