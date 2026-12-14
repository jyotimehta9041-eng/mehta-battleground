// MEHTA BATTLEGROUND - Step 5: गोली, हेल्थ और जीत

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
let alive = true;
let player = null;
let currentLobby = null;
let myHp = 100;
let myAmmo = 30;
let reloading = false;
const others = {};

// कैमरे की दिशा
let camYaw = 0;
let camPitch = 0.45;
const CAM_DIST = 10;
const LOOK_SENS = 0.006;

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
  others[p.id] = {
    mesh: mesh, tx: p.x, tz: p.z, try_: p.ry || 0,
    color: p.color, name: p.name, hp: p.hp === undefined ? 100 : p.hp, alive: true
  };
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

function toMap(wx, wz) {
  const dx = wx - player.position.x;
  const dz = wz - player.position.z;
  const s = Math.sin(camYaw);
  const c = Math.cos(camYaw);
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

  for (const id in others) {
    const o = others[id];
    if (!o.alive) continue;
    const p = toMap(o.mesh.position.x, o.mesh.position.z);
    c.fillStyle = hexCss(o.color);
    c.beginPath();
    c.arc(p.x, p.y, 7, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#fff';
    c.lineWidth = 2;
    c.stroke();
  }

  // तुम: तीर
  const ry = player.rotation.y;
  c.save();
  c.translate(half, half);
  c.rotate(Math.PI - ry + camYaw);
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

// ---------- HUD के हिस्से ----------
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
const fireBtn = document.getElementById('fireBtn');
const reloadBtn = document.getElementById('reloadBtn');
const hpWrap = document.getElementById('hpWrap');
const hpFill = document.getElementById('hpFill');
const ammoTxt = document.getElementById('ammoTxt');
const crossEl = document.getElementById('cross');
const msgEl = document.getElementById('msg');
const endScreen = document.getElementById('endScreen');
const endTitle = document.getElementById('endTitle');
const endSub = document.getElementById('endSub');

try {
  nameInput.value = localStorage.getItem('mbName') || '';
} catch (e) {}

function showGameUI(on) {
  const d = on ? 'block' : 'none';
  joyZone.style.display = d;
  fireBtn.style.display = d;
  reloadBtn.style.display = d;
  hpWrap.style.display = d;
  crossEl.style.display = d;
  mapCanvas.style.display = d;
  hud.style.display = d;
  if (!on) {
    msgEl.style.display = 'none';
    endScreen.style.display = 'none';
  }
}

function showMenu() {
  menuPanel.style.display = 'block';
  roomPanel.style.display = 'none';
  lobbyEl.style.display = 'flex';
  showGameUI(false);
}

function showRoom() {
  menuPanel.style.display = 'none';
  roomPanel.style.display = 'block';
  lobbyEl.style.display = 'flex';
  showGameUI(false);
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

let msgTimer = null;
function flashMsg(text) {
  msgEl.textContent = text;
  msgEl.style.display = 'block';
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => { msgEl.style.display = 'none'; }, 2500);
}

function updateBars() {
  hpFill.style.width = Math.max(0, myHp) + '%';
  hpFill.style.background = myHp > 60 ? '#4caf50' : (myHp > 30 ? '#ffb300' : '#e53935');
  ammoTxt.textContent = reloading ? 'Reload...' : (myAmmo + ' / 30');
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

// ---------- गोली का निशान (ट्रेसर) ----------
const tracers = [];
const tracerMat = new THREE.LineBasicMaterial({ color: 0xffee00 });

function addTracer(x, z, dx, dz, len) {
  const geo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(x, 1.4, z),
    new THREE.Vector3(x + dx * len, 1.4, z + dz * len)
  ]);
  const line = new THREE.Line(geo, tracerMat);
  scene.add(line);
  tracers.push({ line: line, life: 0.12 });
}

function updateTracers(dt) {
  for (let i = tracers.length - 1; i >= 0; i--) {
    tracers[i].life -= dt;
    if (tracers[i].life <= 0) {
      scene.remove(tracers[i].line);
      tracers[i].line.geometry.dispose();
      tracers.splice(i, 1);
    }
  }
}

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
  myHp = 100;
  myAmmo = 30;
  reloading = false;
  alive = true;
  updateBars();
  playing = true;
  lobbyEl.style.display = 'none';
  showGameUI(true);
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

socket.on('shot', (d) => {
  addTracer(d.x, d.z, d.dx, d.dz, d.len);
});

socket.on('hpUpdate', (d) => {
  if (d.id === myId) {
    myHp = d.hp;
    updateBars();
    flashMsg('तुम्हें गोली लगी!');
  } else if (others[d.id]) {
    others[d.id].hp = d.hp;
  }
});

socket.on('playerDied', (d) => {
  if (d.id === myId) {
    alive = false;
    flashMsg('तुम बाहर हो! ' + d.byName + ' ने मारा');
  } else {
    const o = others[d.id];
    if (o) {
      o.alive = false;
      o.mesh.visible = false;
    }
    flashMsg(d.byName + ' ने ' + d.name + ' को मारा');
  }
});

socket.on('ammo', (d) => {
  myAmmo = d.ammo;
  reloading = d.reloading;
  updateBars();
});

socket.on('gameOver', (d) => {
  endScreen.style.display = 'flex';
  if (d.winnerId === myId) {
    endTitle.textContent = 'तुम जीत गए! 🏆';
  } else if (d.winnerId) {
    endTitle.textContent = d.winnerName + ' जीता';
  } else {
    endTitle.textContent = 'मैच खत्म';
  }
  endSub.textContent = 'कुछ सेकंड में कमरे की लॉबी में वापस...';
});

socket.on('lobbyReset', (d) => {
  playing = false;
  alive = true;
  clearWorldPlayers();
  showRoom();
  renderLobby(d.lobby);
});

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

// ---------- FIRE और RELOAD बटन ----------
let firing = false;
let fireTouchId = null;

fireBtn.addEventListener('touchstart', (e) => {
  e.preventDefault();
  fireTouchId = e.changedTouches[0].identifier;
  firing = true;
  fireBtn.classList.add('down');
}, { passive: false });

function endFire(e) {
  for (const t of e.changedTouches) {
    if (t.identifier === fireTouchId) {
      firing = false;
      fireTouchId = null;
      fireBtn.classList.remove('down');
    }
  }
}
fireBtn.addEventListener('touchend', endFire);
fireBtn.addEventListener('touchcancel', endFire);

reloadBtn.addEventListener('touchstart', (e) => {
  e.preventDefault();
  if (playing && alive) socket.emit('reload');
}, { passive: false });

// ---------- कैमरा घुमाना (स्क्रीन के दाएँ हिस्से पर घसीटो) ----------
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
let lastFire = 0;

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;

  updateTracers(dt);

  if (playing && player) {
    // चलना (सिर्फ जीवित रहने पर)
    let vx = 0;
    let vz = 0;
    if (alive) {
      const fx = -Math.sin(camYaw);
      const fz = -Math.cos(camYaw);
      const rx = Math.cos(camYaw);
      const rz = -Math.sin(camYaw);
      vx = (fx * joy.y + rx * joy.x) * SPEED;
      vz = (fz * joy.y + rz * joy.x) * SPEED;

      const nx = player.position.x + vx * dt;
      const nz = player.position.z + vz * dt;
      if (!nearBuilding(nx, player.position.z, 0.5)) player.position.x = nx;
      if (!nearBuilding(player.position.x, nz, 0.5)) player.position.z = nz;
      player.position.x = Math.max(-190, Math.min(190, player.position.x));
      player.position.z = Math.max(-190, Math.min(190, player.position.z));
    }

    // मुँह: गोली चलाते समय कैमरे की दिशा में, वरना चलने की दिशा में
    if (alive) {
      let target = null;
      if (firing) {
        target = Math.atan2(-Math.sin(camYaw), -Math.cos(camYaw));
      } else if (Math.abs(vx) + Math.abs(vz) > 0.1) {
        target = Math.atan2(vx, vz);
      }
      if (target !== null) {
        let diff = target - player.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        player.rotation.y += diff * Math.min(1, dt * 12);
      }
    }

    player.visible = alive;

    // गोली चलाना (सर्वर तय करेगा कि लग
