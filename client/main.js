// MEHTA BATTLEGROUND - Step 4.6: कैमरा घुमाना (दायाँ अंगूठा) + मिनी-मैप

const canvas = document.getElementById('game');
const hud = document.getElementById('hud');

// ---------- रेंडरर, सीन, कैमरा ----------
const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 40, 140);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 200);

scene.add(new THREE.HemisphereLight(0xffffff, 0x446644, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 0.6);
sun.position.set(50, 100, 30);
scene.add(sun);

// ---------- हमेशा एक जैसा random ----------
let seed = 12345;
function rand() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}

// ---------- ज़मीन और सड़क ----------
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(400, 400),
  new THREE.MeshLambertMaterial({ color: 0x4a8f3c })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const road = new THREE.Mesh(
  new THREE.PlaneGeometry(8, 400),
  new THREE.MeshLambertMaterial({
    color: 0x444444,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  })
);
road.rotation.x = -Math.PI / 2;
road.position.y = 0.05;
scene.add(road);

// ---------- इमारतें ----------
const buildings = [
  { x: 20, z: -20, w: 10, d: 8, h: 7, c: 0xb5651d },
  { x: -25, z: -35, w: 12, d: 10, h: 9, c: 0x8a8a8a },
  { x: 30, z: 25, w: 9, d: 9, h: 6, c: 0xc9b037 },
  { x: -30, z: 20, w: 11, d: 8, h: 8, c: 0x9c4a4a },
  { x: 45, z: -50, w: 14, d: 10, h: 10, c: 0x5b7fa6 },
  { x: -50, z: -10, w: 8, d: 12, h: 7, c: 0x7a9a5a }
];
buildings.forEach((b) => {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(b.w, b.h, b.d),
    new THREE.MeshLambertMaterial({ color: b.c })
  );
  mesh.position.set(b.x, b.h / 2, b.z);
  scene.add(mesh);
});

function nearBuilding(x, z, margin) {
  for (const b of buildings) {
    if (Math.abs(x - b.x) < b.w / 2 + margin && Math.abs(z - b.z) < b.d / 2 + margin) return true;
  }
  return false;
}

// ---------- पेड़ ----------
const treePositions = [];
while (treePositions.length < 90) {
  const x = (rand() - 0.5) * 360;
  const z = (rand() - 0.5) * 360;
  if (Math.abs(x) < 7) continue;
  if (Math.hypot(x, z) < 10) continue;
  if (nearBuilding(x, z, 4)) continue;
  treePositions.push({ x: x, z: z, s: 0.8 + rand() * 0.8 });
}

const trunks = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.3, 0.4, 2, 6),
  new THREE.MeshLambertMaterial({ color: 0x6b4423 }),
  treePositions.length
);
const leaves = new THREE.InstancedMesh(
  new THREE.ConeGeometry(2, 4, 6),
  new THREE.MeshLambertMaterial({ color: 0x1f6b2a }),
  treePositions.length
);
const dummy = new THREE.Object3D();
treePositions.forEach((t, i) => {
  dummy.position.set(t.x, 1 * t.s, t.z);
  dummy.scale.set(t.s, t.s, t.s);
  dummy.updateMatrix();
  trunks.setMatrixAt(i, dummy.matrix);

  dummy.position.set(t.x, 4 * t.s, t.z);
  dummy.updateMatrix();
  leaves.setMatrixAt(i, dummy.matrix);
});
scene.add(trunks);
scene.add(leaves);

// ---------- नाम का लेबल ----------
function makeLabel(text) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#ffffff';
  g.font = 'bold 36px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 34);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })
  );
  sprite.scale.set(2.4, 0.6, 1);
  sprite.position.y = 3;
  sprite.renderOrder = 10;
  return sprite;
}

// ---------- खिलाड़ी बनाने का function ----------
function makePlayer(color, name) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.4, 1.8, 8),
    new THREE.MeshLambertMaterial({ color: color })
  );
  body.position.y = 0.9;
  g.add(body);
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 8, 8),
    new THREE.MeshLambertMaterial({ color: 0xffd7a8 })
  );
  head.position.y = 2.1;
  g.add(head);
  const nose = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.2, 0.3),
    new THREE.MeshLambertMaterial({ color: 0x222222 })
  );
  nose.position.set(0, 1.5, 0.45);
  g.add(nose);
  g.add(makeLabel(name));
  return g;
}

// ---------- स्थिति ----------
let myId = null;
let myName = '';
let playing = false;
let player = null;
let currentLobby = null;
const others = {};

// कैमरे की दिशा
let camYaw = 0;          // बाएँ-दाएँ घुमाव
let camPitch = 0.45;     // ऊपर-नीचे झुकाव
const CAM_DIST = 10;
const LOOK_SENS = 0.006; // घूमने की संवेदनशीलता: बड़ा नंबर = तेज़ घूमना

function clearWorldPlayers() {
  if (player) { scene.remove(player); player = null; }
  for (const id in others) {
    scene.remove(others[id].mesh);
    delete others[id];
  }
}

function addOther(p) {
  if (others[p.id] || p.id === myId) return;
  const mesh = makePlayer(p.color, p.name);
  mesh.position.set(p.x, 0, p.z);
  mesh.rotation.y = p.ry || 0;
  scene.add(mesh);
  others[p.id] = { mesh: mesh, tx: p.x, tz: p.z, try_: p.ry || 0, color: p.color };
}

function removeOther(id) {
  if (!others[id]) return;
  scene.remove(others[id].mesh);
  delete others[id];
}

// ---------- मिनी-मैप ----------
const mapCanvas = document.getElementById('miniMap');
const mapCtx = mapCanvas.getContext('2d');
const MAP_SIZE = 240;
const MAP_RANGE = 60;
const MAP_SCALE = (MAP_SIZE / 2) / MAP_RANGE;

function hexCss(n) {
  return '#' + ('000000' + n.toString(16)).slice(-6);
}

// दुनिया की जगह -> नक्शे की जगह (कैमरे की दिशा के साथ घूमता है)
function toMap(wx, wz) {
  const dx = wx - player.position.x;
  const dz = wz - player.position.z;
  const s = Math.sin(camYaw);
  const c = Math.cos(camYaw);
  // कैमरे के हिसाब से: right और forward
  const right = dx * c - dz * s;
  const fwd = -(dx * s + dz * c);
  return {
    x: MAP_SIZE / 2 + right * MAP_SCALE,
    y: MAP_SIZE / 2 - fwd * MAP_SCALE
  };
}

function drawMiniMap() {
  if (!player) return;
  const c = mapCtx;
  const half = MAP_SIZE / 2;
  c.clearRect(0, 0, MAP_SIZE, MAP_SIZE);

  c.save();
  c.beginPath();
  c.arc(half, half, half - 2, 0, Math.PI * 2);
  c.clip();

  c.fillStyle = 'rgba(70, 130, 60, 0.85)';
  c.fillRect(0, 0, MAP_SIZE, MAP_SIZE);

  // सड़क (x = -4 से 4, z की पूरी लंबाई)
  const a = toMap(-4, -200);
  const b = toMap(4, -200);
  const d = toMap(-4, 200);
  const e = toMap(4, 200);
  c.fillStyle = 'rgba(90, 90, 90, 0.95)';
  c.beginPath();
  c.moveTo(a.x, a.y);
  c.lineTo(b.x, b.y);
  c.lineTo(e.x, e.y);
  c.lineTo(d.x, d.y);
  c.closePath();
  c.fill();

  // इमारतें (घूमे हुए चौकोर)
  buildings.forEach((bd) => {
    const p1 = toMap(bd.x - bd.w / 2, bd.z - bd.d / 2);
    const p2 = toMap(bd.x + bd.w / 2, bd.z - bd.d / 2);
    const p3 = toMap(bd.x + bd.w / 2, bd.z + bd.d / 2);
    const p4 = toMap(bd.x - bd.w / 2, bd.z + bd.d / 2);
    c.fillStyle = hexCss(bd.c);
    c.beginPath();
    c.moveTo(p1.x, p1.y);
    c.lineTo(p2.x, p2.y);
    c.lineTo(p3.x, p3.y);
    c.lineTo(p4.x, p4.y);
    c.closePath();
    c.fill();
  });

  // बाकी खिलाड़ी
  for (const id in others) {
    const o = others[id];
    const p = toMap(o.mesh.position.x, o.mesh.position.z);
    c.fillStyle = hexCss(o.color);
    c.beginPath();
    c.arc(p.x, p.y, 7, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#fff';
    c.lineWidth = 2;
    c.stroke();
  }

  // तुम: तीर, नोक उस तरफ जिधर तुम्हारा खिलाड़ी देख रहा है
  const ry = player.rotation.y;
  c.save();
  c.translate(half, half);
  c.rotate(ry - (camYaw + Math.PI) + Math.PI);
  c.fillStyle = '#ffd400';
  c.strokeStyle = '#000';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(0, -13);
  c.lineTo(9, 10);
  c.lineTo(0, 5);
  c.lineTo(-9, 10);
  c.closePath();
  c.fill();
  c.stroke();
  c.restore();

  c.restore();
}

// ---------- लॉबी के हिस्से ----------
const lobbyEl = document.getElementById('lobby');
const menuPanel = document.getElementById('menuPanel');
const roomPanel = document.getElementById('roomPanel');
const nameInput = document.getElementById('nameInput');
const codeInput = document.getElementById('codeInput');
const errEl = document.getElementById('err');
const err2El = document.getElementById('err2');
const roomCodeEl = document.getElementById('roomCode');
const plistEl = document.getElementById('plist');
const roomInfoEl = document.getElementById('roomInfo');
const startBtn = document.getElementById('startBtn');
const joyZone = document.getElementById('joyZone');

try {
  nameInput.value = localStorage.getItem('mbName') || '';
} catch (e) {}

function showMenu() {
  menuPanel.style.display = 'block';
  roomPanel.style.display = 'none';
  lobbyEl.style.display = 'flex';
  joyZone.style.display = 'none';
  mapCanvas.style.display = 'none';
  hud.style.display = 'none';
}

function showRoom() {
  menuPanel.style.display = 'none';
  roomPanel.style.display = 'block';
  lobbyEl.style.display = 'flex';
}

function showError(msg) {
  errEl.textContent = msg;
  err2El.textContent = msg;
}

function readName() {
  const n = nameInput.value.trim();
  try { localStorage.setItem('mbName', n); } catch (e) {}
  return n;
}

function renderLobby(lobby) {
  currentLobby = lobby;
  roomCodeEl.textContent = lobby.code;
  plistEl.innerHTML = '';
  lobby.players.forEach((p) => {
    const row = document.createElement('div');
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = hexCss(p.color);
    row.appendChild(dot);
    let label = p.name;
    if (p.id === lobby.hostId) label += ' (मालिक)';
    if (p.id === myId) label += ' (तुम)';
    row.appendChild(document.createTextNode(label));
    plistEl.appendChild(row);
  });
  roomInfoEl.textContent = lobby.players.length + ' / ' + lobby.max +
    ' खिलाड़ी  |  शुरू करने के लिए कम से कम ' + lobby.min + ' चाहिए';
  const isHost = lobby.hostId === myId;
  startBtn.style.display = isHost ? 'inline-block' : 'none';
  if (isHost && lobby.players.length < lobby.min) {
    startBtn.classList.add('off');
  } else {
    startBtn.classList.remove('off');
  }
}

document.getElementById('createBtn').addEventListener('click', () => {
  errEl.textContent = '';
  socket.emit('createRoom', { name: readName() });
});

document.getElementById('joinBtn').addEventListener('click', () => {
  errEl.textContent = '';
  const code = codeInput.value.trim().toUpperCase();
  if (code.length !== 4) {
    errEl.textContent = '4 अक्षर का कोड डालो।';
    return;
  }
  socket.emit('joinRoom', { name: readName(), code: code });
});

startBtn.addEventListener('click', () => {
  err2El.textContent = '';
  socket.emit('startGame');
});

document.getElementById('leaveBtn').addEventListener('click', () => {
  socket.emit('leaveRoom');
  playing = false;
  clearWorldPlayers();
  currentLobby = null;
  showMenu();
});

// ---------- सर्वर कनेक्शन ----------
const socket = io();

socket.on('connect', () => { hud.textContent = 'Connected'; });
socket.on('disconnect', () => {
  hud.textContent = 'Disconnected...';
  playing = false;
  clearWorldPlayers();
  showMenu();
  errEl.textContent = 'कनेक्शन टूट गया। दोबारा कोशिश करो।';
});

socket.on('errorMsg', (msg) => { showError(msg); });

socket.on('roomJoined', (data) => {
  myId = data.id;
  showRoom();
  renderLobby(data.lobby);
});

socket.on('lobbyUpdate', (lobby) => {
  renderLobby(lobby);
  if (playing) {
    hud.textContent = myName + ' | खिलाड़ी: ' + lobby.players.length;
  }
});

socket.on('gameStarted', (data) => {
  clearWorldPlayers();
  const mine = data.players[myId];
  if (!mine) return;
  myName = mine.name;
  player = makePlayer(mine.color, mine.name);
  player.position.set(mine.x, 0, mine.z);
  scene.add(player);
  for (const id in data.players) addOther(data.players[id]);
  camYaw = 0;
  camPitch = 0.45;
  playing = true;
  lobbyEl.style.display = 'none';
  joyZone.style.display = 'block';
  mapCanvas.style.display = 'block';
  hud.style.display = 'block';
  hud.textContent = myName + ' | खिलाड़ी: ' + Object.keys(data.players).length;
});

socket.on('playerMoved', (d) => {
  const o = others[d.id];
  if (!o) return;
  o.tx = d.x;
  o.tz = d.z;
  o.try_ = d.ry;
});

socket.on('playerLeft', (id) => { removeOther(id); });

// ---------- जॉयस्टिक (टच) ----------
const zone = document.getElementById('joyZone');
const knob = document.getElementById('joyKnob');
const joy = { x: 0, y: 0 };
let joyId = null;
const JOY_R = 50;

function setJoy(t) {
  const r = zone.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  let dx = t.clientX - cx;
  let dy = t.clientY - cy;
  const d = Math.hypot(dx, dy);
  if (d > JOY_R) { dx = dx / d * JOY_R; dy = dy / d * JOY_R; }
  knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
  joy.x = dx / JOY_R;
  joy.y = -dy / JOY_R;
}
function endJoy(e) {
  for (const t of e.changedTouches) {
    if (t.identifier === joyId) {
      joyId = null;
      joy.x = 0;
      joy.y = 0;
      knob.style.transform = 'translate(0px,0px)';
    }
  }
}
zone.addEventListener('touchstart', (e) => {
  e.preventDefault();
  const t = e.changedTouches[0];
  joyId = t.identifier;
  setJoy(t);
}, { passive: false });
zone.addEventListener('touchmove', (e) => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === joyId) setJoy(t);
  }
}, { passive: false });
zone.addEventListener('touchend', endJoy);
zone.addEventListener('touchcancel', endJoy);

// ---------- कैमरा घुमाना (स्क्रीन के दाएँ आधे हिस्से पर घसीटो) ----------
let lookId = null;
let lookX = 0;
let lookY = 0;

canvas.addEventListener('touchstart', (e) => {
  if (!playing) return;
  for (const t of e.changedTouches) {
    if (lookId === null && t.clientX > window.innerWidth * 0.4) {
      lookId = t.identifier;
      lookX = t.clientX;
      lookY = t.clientY;
    }
  }
}, { passive: true });

canvas.addEventListener('touchmove', (e) => {
  if (!playing) return;
  for (const t of e.changedTouches) {
    if (t.identifier === lookId) {
      const dx = t.clientX - lookX;
      const dy = t.clientY - lookY;
      lookX = t.clientX;
      lookY = t.clientY;
      camYaw -= dx * LOOK_SENS;
      camPitch += dy * LOOK_SENS;
      camPitch = Math.max(0.1, Math.min(1.2, camPitch));
    }
  }
}, { passive: true });

function endLook(e) {
  for (const t of e.changedTouches) {
    if (t.identifier === lookId) lookId = null;
  }
}
canvas.addEventListener('touchend', endLook);
canvas.addEventListener('touchcancel', endLook);

// ---------- मुख्य लूप ----------
const SPEED = 7;
let last = performance.now();
let lastSend = 0;

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;

  if (playing && player) {
    // कैमरे की दिशा के हिसाब से आगे और दाएँ
    const fx = -Math.sin(camYaw);
    const fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw);
    const rz = -Math.sin(camYaw);
    const vx = (fx * joy.y + rx * joy.x) * SPEED;
    const vz = (fz * joy.y + rz * joy.x) * SPEED;

    const nx = player.position.x + vx * dt;
    const nz = player.position.z + vz * dt;
    if (!nearBuilding(nx, player.position.z, 0.5)) player.position.x = nx;
    if (!nearBuilding(player.position.x, nz, 0.5)) player.position.z = nz;
    player.position.x = Math.max(-190, Math.min(190, player.position.x));
    player.position.z = Math.max(-190, Math.min(190, player.position.z));

    if (Math.abs(vx) + Math.abs(vz) > 0.1) {
      const target = Math.atan2(vx, vz);
      let diff = target - player.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.rotation.y += diff * Math.min(1, dt * 12);
    }

    if (now - lastSend > 66) {
      lastSend = now;
      socket.emit('move', {
        x: player.position.x,
        z: player.position.z,
        ry: player.rotation.y
      });
    }

    const k = 1 - Math.pow(0.0005, dt);
    for (const id in others) {
      const o = others[id];
      o.mesh.position.x += (o.tx - o.mesh.position.x) * k;
      o.mesh.position.z += (o.tz - o.mesh.position.z) * k;
      let diff = o.try_ - o.mesh.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      o.mesh.rotation.y += diff * k;
    }

    // कैमरा खिलाड़ी के चारों तरफ घूमता है
    const cx = player.position.x + Math.sin(camYaw) * Math.cos(camPitch) * CAM_DIST;
    const cz = player.position.z + Math.cos(camYaw) * Math.cos(camPitch) * CAM_DIST;
    const cy = 1.5 + Math.sin(camPitch) * CAM_DIST;
    camera.position.set(cx, cy, cz);
    camera.lookAt(player.position.x, 1.5, player.position.z);

    drawMiniMap();
  } else {
    const a = now / 8000;
    camera.position.set(Math.sin(a) * 40, 14, Math.cos(a) * 40);
    camera.lookAt(0, 2, 0);
  }

  renderer.render(scene, camera);
}
requestAnimationFrame(loop);

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

showMenu();
