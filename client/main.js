// MEHTA BATTLEGROUND - v5.1: सुरक्षित संस्करण (गोली, हेल्थ, जीत)

// ---------- छोटे मददगार ----------
function $(id) { return document.getElementById(id); }
function on(el, ev, fn, opt) { if (el) el.addEventListener(ev, fn, opt); }
function show(el, d) { if (el) el.style.display = d; }
function hexCss(n) { return '#' + ('000000' + n.toString(16)).slice(-6); }

// ---------- पेज के हिस्से ----------
const canvas = $('game');
const hud = $('hud');
const mapCanvas = $('miniMap');
const mapCtx = mapCanvas ? mapCanvas.getContext('2d') : null;
const lobbyEl = $('lobby');
const menuPanel = $('menuPanel');
const roomPanel = $('roomPanel');
const nameInput = $('nameInput');
const codeInput = $('codeInput');
const errEl = $('err');
const err2El = $('err2');
const roomCodeEl = $('roomCode');
const plistEl = $('plist');
const roomInfoEl = $('roomInfo');
const startBtn = $('startBtn');
const joyZone = $('joyZone');
const joyKnob = $('joyKnob');
const fireBtn = $('fireBtn');
const reloadBtn = $('reloadBtn');
const hpWrap = $('hpWrap');
const hpFill = $('hpFill');
const ammoTxt = $('ammoTxt');
const crossEl = $('cross');
const msgEl = $('msg');
const endScreen = $('endScreen');
const endTitle = $('endTitle');
const endSub = $('endSub');

function setStatus(text) {
  if (errEl) errEl.textContent = text;
}

// कोई भी error आए तो लॉबी में दिखाओ
window.addEventListener('error', function (e) {
  setStatus('Error: ' + (e.message || 'अज्ञात') + ' (लाइन ' + (e.lineno || '?') + ')');
});

// ---------- स्थिति ----------
let myId = null;
let myName = '';
let playing = false;
let alive = true;
let player = null;
let myHp = 100;
let myAmmo = 30;
let reloading = false;
const others = {};

let camYaw = 0;
let camPitch = 0.45;
const CAM_DIST = 10;
const LOOK_SENS = 0.006;

const joy = { x: 0, y: 0 };
let firing = false;

try {
  if (nameInput) nameInput.value = localStorage.getItem('mbName') || '';
} catch (e) {}

// ---------- सर्वर कनेक्शन (सबसे पहले) ----------
let socket = null;
try {
  socket = io();
} catch (e) {
  setStatus('सर्वर लाइब्रेरी नहीं मिली। पेज Refresh करो।');
}

function emit(name, data) {
  if (!socket || !socket.connected) {
    setStatus('सर्वर से नहीं जुड़ा। 30-50 सेकंड रुककर पेज Refresh करो।');
    return false;
  }
  socket.emit(name, data);
  return true;
}

function readName() {
  const n = nameInput ? nameInput.value.trim() : '';
  try { localStorage.setItem('mbName', n); } catch (e) {}
  return n;
}

function showGameUI(onFlag) {
  const d = onFlag ? 'block' : 'none';
  show(joyZone, d);
  show(fireBtn, d);
  show(reloadBtn, d);
  show(hpWrap, d);
  show(crossEl, d);
  show(mapCanvas, d);
  show(hud, d);
  if (!onFlag) {
    show(msgEl, 'none');
    show(endScreen, 'none');
  }
}

function showMenu() {
  show(menuPanel, 'block');
  show(roomPanel, 'none');
  show(lobbyEl, 'flex');
  showGameUI(false);
}

function showRoom() {
  show(menuPanel, 'none');
  show(roomPanel, 'block');
  show(lobbyEl, 'flex');
  showGameUI(false);
}

function showError(msg) {
  if (errEl) errEl.textContent = msg;
  if (err2El) err2El.textContent = msg;
}

let msgTimer = null;
function flashMsg(text) {
  if (!msgEl) return;
  msgEl.textContent = text;
  msgEl.style.display = 'block';
  clearTimeout(msgTimer);
  msgTimer = setTimeout(function () { msgEl.style.display = 'none'; }, 2500);
}

function updateBars() {
  if (hpFill) {
    hpFill.style.width = Math.max(0, myHp) + '%';
    hpFill.style.background = myHp > 60 ? '#4caf50' : (myHp > 30 ? '#ffb300' : '#e53935');
  }
  if (ammoTxt) ammoTxt.textContent = reloading ? 'Reload...' : (myAmmo + ' / 30');
}

function renderLobby(lobby) {
  if (!roomCodeEl || !plistEl) return;
  roomCodeEl.textContent = lobby.code;
  plistEl.innerHTML = '';
  lobby.players.forEach(function (p) {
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
  if (roomInfoEl) {
    roomInfoEl.textContent = lobby.players.length + ' / ' + lobby.max +
      ' खिलाड़ी  |  शुरू करने के लिए कम से कम ' + lobby.min + ' चाहिए';
  }
  const isHost = lobby.hostId === myId;
  if (startBtn) {
    startBtn.style.display = isHost ? 'inline-block' : 'none';
    if (isHost && lobby.players.length < lobby.min) startBtn.classList.add('off');
    else startBtn.classList.remove('off');
  }
}

// ---------- लॉबी के बटन ----------
on($('createBtn'), 'click', function () {
  setStatus('');
  emit('createRoom', { name: readName() });
});

on($('joinBtn'), 'click', function () {
  setStatus('');
  const code = codeInput ? codeInput.value.trim().toUpperCase() : '';
  if (code.length !== 4) {
    setStatus('4 अक्षर का कोड डालो।');
    return;
  }
  emit('joinRoom', { name: readName(), code: code });
});

on(startBtn, 'click', function () {
  if (err2El) err2El.textContent = '';
  emit('startGame');
});

on($('leaveBtn'), 'click', function () {
  if (socket) socket.emit('leaveRoom');
  playing = false;
  clearWorldPlayers();
  showMenu();
});

// ---------- सर्वर के संदेश ----------
if (socket) {
  socket.on('connect', function () {
    setStatus('v5.1 | सर्वर से जुड़ गए ✓');
  });
  socket.on('connect_error', function () {
    setStatus('सर्वर से जुड़ नहीं पा रहे। थोड़ी देर रुको...');
  });
  socket.on('disconnect', function () {
    playing = false;
    clearWorldPlayers();
    showMenu();
    setStatus('कनेक्शन टूट गया। पेज Refresh करो।');
  });

  socket.on('errorMsg', function (msg) { showError(msg); });

  socket.on('roomJoined', function (data) {
    myId = data.id;
    showRoom();
    renderLobby(data.lobby);
  });

  socket.on('lobbyUpdate', function (lobby) {
    renderLobby(lobby);
    if (playing && hud) hud.textContent = myName + ' | खिलाड़ी: ' + lobby.players.length;
  });

  socket.on('gameStarted', function (data) {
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
    show(lobbyEl, 'none');
    showGameUI(true);
    if (hud) hud.textContent = myName + ' | खिलाड़ी: ' + Object.keys(data.players).length;
  });

  socket.on('playerMoved', function (d) {
    const o = others[d.id];
    if (!o) return;
    o.tx = d.x;
    o.tz = d.z;
    o.try_ = d.ry;
  });

  socket.on('playerLeft', function (id) { removeOther(id); });

  socket.on('shot', function (d) { addTracer(d.x, d.z, d.dx, d.dz, d.len); });

  socket.on('hpUpdate', function (d) {
    if (d.id === myId) {
      myHp = d.hp;
      updateBars();
      flashMsg('तुम्हें गोली लगी!');
    } else if (others[d.id]) {
      others[d.id].hp = d.hp;
    }
  });

  socket.on('playerDied', function (d) {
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

  socket.on('ammo', function (d) {
    myAmmo = d.ammo;
    reloading = d.reloading;
    updateBars();
  });

  socket.on('gameOver', function (d) {
    show(endScreen, 'flex');
    if (endTitle) {
      if (d.winnerId === myId) endTitle.textContent = 'तुम जीत गए! 🏆';
      else if (d.winnerId) endTitle.textContent = d.winnerName + ' जीता';
      else endTitle.textContent = 'मैच खत्म';
    }
    if (endSub) endSub.textContent = 'कुछ सेकंड में कमरे की लॉबी में वापस...';
  });

  socket.on('lobbyReset', function (d) {
    playing = false;
    alive = true;
    clearWorldPlayers();
    showRoom();
    renderLobby(d.lobby);
  });
}

showMenu();
setStatus('v5.1 लोड हुआ... सर्वर से जुड़ रहे हैं');

// =====================================================
//                  3D दुनिया
// =====================================================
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

let seed = 12345;
function rand() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}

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

const buildings = [
  { x: 20, z: -20, w: 10, d: 8, h: 7, c: 0xb5651d },
  { x: -25, z: -35, w: 12, d: 10, h: 9, c: 0x8a8a8a },
  { x: 30, z: 25, w: 9, d: 9, h: 6, c: 0xc9b037 },
  { x: -30, z: 20, w: 11, d: 8, h: 8, c: 0x9c4a4a },
  { x: 45, z: -50, w: 14, d: 10, h: 10, c: 0x5b7fa6 },
  { x: -50, z: -10, w: 8, d: 12, h: 7, c: 0x7a9a5a }
];
buildings.forEach(function (b) {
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
treePositions.forEach(function (t, i) {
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

// ---------- गोली का निशान ----------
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

// ---------- मिनी-मैप ----------
const MAP_SIZE = 240;
const MAP_RANGE = 60;
const MAP_SCALE = (MAP_SIZE / 2) / MAP_RANGE;

function toMap(wx, wz) {
  const dx = wx - player.position.x;
  const dz = wz - player.position.z;
  const s = Math.sin(camYaw);
  const c = Math.cos(camYaw);
  const right = dx * c - dz * s;
  const fwd = -(dx * s + dz * c);
  return { x: MAP_SIZE / 2 + right * MAP_SCALE, y: MAP_SIZE / 2 - fwd * MAP_SCALE };
}

function drawMiniMap() {
  if (!player || !mapCtx) return;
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

  buildings.forEach(function (bd) {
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

  c.save();
  c.translate(half, half);
  c.rotate(Math.PI - player.rotation.y + camYaw);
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

// ---------- जॉयस्टिक ----------
const JOY_R = 50;
let joyId = null;

function setJoy(t) {
  const r = joyZone.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  let dx = t.clientX - cx;
  let dy = t.clientY - cy;
  const d = Math.hypot(dx, dy);
  if (d > JOY_R) { dx = dx / d * JOY_R; dy = dy / d * JOY_R; }
  if (joyKnob) joyKnob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
  joy.x = dx / JOY_R;
  joy.y = -dy / JOY_R;
}
function endJoy(e) {
  for (const t of e.changedTouches) {
    if (t.identifier === joyId) {
      joyId = null;
      joy.x = 0;
      joy.y = 0;
      if (joyKnob) joyKnob.style.transform = 'translate(0px,0px)';
    }
  }
}
on(joyZone, 'touchstart', function (e) {
  e.preventDefault();
  const t = e.changedTouches[0];
  joyId = t.identifier;
  setJoy(t);
}, { passive: false });
on(joyZone, 'touchmove', function (e) {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === joyId) setJoy(t);
  }
}, { passive: false });
on(joyZone, 'touchend', endJoy);
on(joyZone, 'touchcancel', endJoy);

// ---------- FIRE और RELOAD ----------
let fireTouchId = null;

on(fireBtn, 'touchstart', function (e) {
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
      if (fireBtn) fireBtn.classList.remove('down');
    }
  }
}
on(fireBtn, 'touchend', endFire);
on(fireBtn, 'touchcancel', endFire);

on(reloadBtn, 'touchstart', function (e) {
  e.preventDefault();
  if (playing && alive && socket) socket.emit('reload');
}, { passive: false });

// ---------- कैमरा घुमाना ----------
let lookId = null;
let lookX = 0;
let lookY = 0;

on(canvas, 'touchstart', function (e) {
  if (!playing) return;
  for (const t of e.changedTouches) {
    if (lookId === null && t.clientX > window.innerWidth * 0.4) {
      lookId = t.identifier;
      lookX = t.clientX;
      lookY = t.clientY;
    }
  }
}, { passive: true });

on(canvas, 'touchmove', function (e) {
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
on(canvas, 'touchend', endLook);
on(canvas, 'touchcancel', endLook);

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

      let target = null;
      if (firing) {
        target = Math.atan2(-Math.sin(camYaw), -Math.cos(camYaw));
      } else if (Math.abs(vx) + Math.abs(vz) > 0.1) {
        target = Math.atan2(vx, vz);
      }
      if (target !== null) {
        let diff = target - player.rotation.y;
        while (diff > Math.PI) di
