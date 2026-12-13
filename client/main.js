// MEHTA BATTLEGROUND - Step 3: असली मल्टीप्लेयर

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

// ---------- हमेशा एक जैसा random (सब खिलाड़ियों के लिए नक्शा समान) ----------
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

// ---------- पेड़ (InstancedMesh = हल्का) ----------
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

// ---------- नाम का लेबल (खिलाड़ी के ऊपर) ----------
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

// ---------- मेरा खिलाड़ी और दूसरे खिलाड़ी ----------
let myId = null;
let me = null;
const others = {};

function addOther(p) {
  if (others[p.id] || p.id === myId) return;
  const mesh = makePlayer(p.color, p.name);
  mesh.position.set(p.x, 0, p.z);
  mesh.rotation.y = p.ry || 0;
  scene.add(mesh);
  others[p.id] = { mesh: mesh, tx: p.x, tz: p.z, try_: p.ry || 0 };
}

function removeOther(id) {
  if (!others[id]) return;
  scene.remove(others[id].mesh);
  delete others[id];
}

// ---------- सर्वर कनेक्शन ----------
const socket = io();
let count = 1;

function updateHud() {
  hud.textContent = (me ? me.name + ' | ' : '') + 'Players online: ' + count;
}

socket.on('connect', () => { hud.textContent = 'Connected'; });
socket.on('disconnect', () => { hud.textContent = 'Disconnected...'; });
socket.on('full', () => { hud.textContent = 'Room full (10 players)'; });

socket.on('init', (data) => {
  myId = data.id;
  const mine = data.players[myId];
  me = { name: mine.name };
  player.add(makeLabel(mine.name));
  player.children[0].material.color.setHex(mine.color);
  player.position.set(mine.x, 0, mine.z);
  for (const id in data.players) addOther(data.players[id]);
  updateHud();
});

socket.on('playerJoined', (p) => { addOther(p); });

socket.on('playerMoved', (d) => {
  const o = others[d.id];
  if (!o) return;
  o.tx = d.x;
  o.tz = d.z;
  o.try_ = d.ry;
});

socket.on('playerLeft', (id) => { removeOther(id); });

socket.on('playerCount', (n) => {
  count = n;
  updateHud();
});

// ---------- मेरा खिलाड़ी ----------
const player = makePlayer(0xff8c00, '');
// खाली लेबल हटाओ (असली नाम init पर लगेगा)
player.remove(player.children[player.children.length - 1]);
player.position.set(0, 0, 5);
scene.add(player);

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

// ---------- मुख्य लूप ----------
const SPEED = 7;
let last = performance.now();
let lastSend = 0;

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;

  const vx = joy.x * SPEED;
  const vz = -joy.y * SPEED;
  const nx = player.position.x + vx * dt;
  const nz = player.position.z + vz * dt;
  if (!nearBuilding(nx, player.position.z, 0.5)) player.position.x = nx;
  if (!nearBuilding(player.position.x, nz, 0.5)) player.position.z = nz;
  player.position.x = Math.max(-190, Math.min(190, player.position.x));
  player.position.z = Math.max(-190, Math.min(190, player.position.z));

  if (Math.abs(vx) + Math.abs(vz) > 0.1) {
    player.rotation.y = Math.atan2(vx, vz);
  }

  // अपनी जगह सर्वर को भेजो (सेकंड में लगभग 15 बार)
  if (myId && now - lastSend > 66) {
    lastSend = now;
    socket.emit('move', {
      x: player.position.x,
      z: player.position.z,
      ry: player.rotation.y
    });
  }

  // दूसरे खिलाड़ियों को धीरे-धीरे उनकी जगह तक ले जाओ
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

  // पीछे से follow करने वाला कैमरा
  const target = new THREE.Vector3(player.position.x, 6, player.position.z + 10);
  camera.position.lerp(target, 1 - Math.pow(0.001, dt));
  camera.lookAt(player.position.x, 1.5, player.position.z);

  renderer.render(scene, camera);
}
requestAnimationFrame(loop);

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});
