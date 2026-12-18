// MEHTA BATTLEGROUND - world.js (3D दुनिया, चलना, ऑटो-निशाना, सेफ ज़ोन)
(function () {
  var canvas = document.getElementById('game');
  var joyZone = document.getElementById('joyZone');
  var joyKnob = document.getElementById('joyKnob');
  if (!canvas || typeof THREE === 'undefined') return;

  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);

  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb);
  scene.fog = new THREE.Fog(0x87ceeb, 40, 140);
  var camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 200);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x446644, 0.9));
  var sun = new THREE.DirectionalLight(0xffffff, 0.6);
  sun.position.set(50, 100, 30);
  scene.add(sun);

  var ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400),
    new THREE.MeshLambertMaterial({ color: 0x4a8f3c }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  var road = new THREE.Mesh(new THREE.PlaneGeometry(8, 400),
    new THREE.MeshLambertMaterial({ color: 0x444444, polygonOffset: true,
      polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  road.rotation.x = -Math.PI / 2;
  road.position.y = 0.05;
  scene.add(road);

  var buildings = [
    { x: 20, z: -20, w: 10, d: 8, h: 7, c: 0xb5651d },
    { x: -25, z: -35, w: 12, d: 10, h: 9, c: 0x8a8a8a },
    { x: 30, z: 25, w: 9, d: 9, h: 6, c: 0xc9b037 },
    { x: -30, z: 20, w: 11, d: 8, h: 8, c: 0x9c4a4a },
    { x: 45, z: -50, w: 14, d: 10, h: 10, c: 0x5b7fa6 },
    { x: -50, z: -10, w: 8, d: 12, h: 7, c: 0x7a9a5a }
  ];
  buildings.forEach(function (b) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d),
      new THREE.MeshLambertMaterial({ color: b.c }));
    m.position.set(b.x, b.h / 2, b.z);
    scene.add(m);
  });

  function nearBuilding(x, z, margin) {
    for (var i = 0; i < buildings.length; i++) {
      var b = buildings[i];
      if (Math.abs(x - b.x) < b.w / 2 + margin && Math.abs(z - b.z) < b.d / 2 + margin) return true;
    }
    return false;
  }

  var seed = 12345;
  function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  var trees = [];
  while (trees.length < 90) {
    var tx = (rand() - 0.5) * 360;
    var tz = (rand() - 0.5) * 360;
    if (Math.abs(tx) < 7 || Math.hypot(tx, tz) < 10 || nearBuilding(tx, tz, 4)) continue;
    trees.push({ x: tx, z: tz, s: 0.8 + rand() * 0.8 });
  }
  var trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.3, 0.4, 2, 6),
    new THREE.MeshLambertMaterial({ color: 0x6b4423 }), trees.length);
  var leaves = new THREE.InstancedMesh(new THREE.ConeGeometry(2, 4, 6),
    new THREE.MeshLambertMaterial({ color: 0x1f6b2a }), trees.length);
  var dummy = new THREE.Object3D();
  trees.forEach(function (t, i) {
    dummy.position.set(t.x, t.s, t.z);
    dummy.scale.set(t.s, t.s, t.s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(t.x, 4 * t.s, t.z);
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
  });
  scene.add(trunks);
  scene.add(leaves);

  // सेफ ज़ोन की दीवार (लाल पारदर्शी बेलन, भीतर से दिखता है)
  var zoneWall = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 30, 48, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.3,
      side: THREE.DoubleSide, fog: false, depthWrite: false }));
  zoneWall.position.y = 15;
  zoneWall.visible = false;
  scene.add(zoneWall);
  var zoneR = 150;

  function makeLabel(text) {
    var c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    var g = c.getContext('2d');
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#fff';
    g.font = 'bold 36px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 34);
    var s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(c), depthTest: false }));
    s.scale.set(2.4, 0.6, 1);
    s.position.y = 3;
    s.renderOrder = 10;
    return s;
  }

  function makePlayer(color, name) {
    var g = new THREE.Group();
    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.8, 8),
      new THREE.MeshLambertMaterial({ color: color }));
    body.position.y = 0.9;
    g.add(body);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8),
      new THREE.MeshLambertMaterial({ color: 0xffd7a8 }));
    head.position.y = 2.1;
    g.add(head);
    var nose = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.3),
      new THREE.MeshLambertMaterial({ color: 0x222222 }));
    nose.position.set(0, 1.5, 0.45);
    g.add(nose);
    g.add(makeLabel(name));
    return g;
  }

  var playing = false;
  var alive = true;
  var firing = false;
  var player = null;
  var others = {};
  var camYaw = 0, camPitch = 0.45;
  var joy = { x: 0, y: 0 };

  function clearAll() {
    if (player) { scene.remove(player); player = null; }
    for (var id in others) { scene.remove(others[id].mesh); }
    others = {};
  }

  function addOther(p) {
    if (others[p.id] || p.id === myId) return;
    var m = makePlayer(p.color, p.name);
    m.position.set(p.x, 0, p.z);
    scene.add(m);
    others[p.id] = { mesh: m, tx: p.x, tz: p.z, tr: p.ry || 0, base: p.color, flash: 0 };
  }

  // ऑटो-निशाना
  function aimYaw() {
    if (!player) return camYaw;
    var fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    var best = null, bestAng = 0.35;
    for (var id in others) {
      var o = others[id];
      if (!o.mesh.visible) continue;
      var dx = o.tx - player.position.x;
      var dz = o.tz - player.position.z;
      var len = Math.hypot(dx, dz);
      if (len < 0.5 || len > 80) continue;
      var c = (dx * fx + dz * fz) / len;
      var ang = Math.acos(Math.max(-1, Math.min(1, c)));
      if (ang < bestAng) { bestAng = ang; best = o; }
    }
    if (best) {
      return Math.atan2(-(best.tx - player.position.x), -(best.tz - player.position.z));
    }
    return camYaw;
  }

  // गोली की लकीरें
  var tracers = [];
  var tracerMat = new THREE.MeshBasicMaterial({ color: 0xffee00, fog: false });
  function addTracer(x, z, dx, dz, len) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, len), tracerMat);
    m.position.set(x + dx * len / 2, 1.4, z + dz * len / 2);
    m.rotation.y = Math.atan2(dx, dz);
    scene.add(m);
    tracers.push({ line: m, life: 0.2 });
  }
  function updateTracers(dt) {
    for (var i = tracers.length - 1; i >= 0; i--) {
      tracers[i].life -= dt;
      if (tracers[i].life <= 0) {
        scene.remove(tracers[i].line);
        tracers[i].line.geometry.dispose();
        tracers.splice(i, 1);
      }
    }
  }

  // गोली लगने का लाल निशान
  var hitEl = document.createElement('div');
  hitEl.style.cssText = 'position:fixed;left:50%;top:50%;margin:-40px 0 0 -40px;width:80px;' +
    'text-align:center;color:#ff1744;font:bold 30px sans-serif;text-shadow:0 0 4px #fff;' +
    'z-index:15;display:none;pointer-events:none;';
  document.body.appendChild(hitEl);
  var hitTimer = null;
  function showHit(hp) {
    hitEl.textContent = '✕ ' + hp;
    hitEl.style.display = 'block';
    clearTimeout(hitTimer);
    hitTimer = setTimeout(function () { hitEl.style.display = 'none'; }, 350);
  }

  // घेरे का टाइमर और चेतावनी
  var zoneTxt = document.createElement('div');
  zoneTxt.style.cssText = 'position:fixed;top:64px;left:50%;transform:translateX(-50%);' +
    'color:#fff;font:bold 14px sans-serif;background:rgba(0,0,0,0.55);padding:4px 12px;' +
    'border-radius:8px;z-index:6;display:none;pointer-events:none;white-space:nowrap;';
  document.body.appendChild(zoneTxt);
  var warnEl = document.createElement('div');
  warnEl.style.cssText = 'position:fixed;top:96px;left:50%;transform:translateX(-50%);' +
    'color:#fff;font:bold 18px sans-serif;background:rgba(229,57,53,0.85);padding:6px 14px;' +
    'border-radius:10px;z-index:7;display:none;pointer-events:none;white-space:nowrap;';
  warnEl.textContent = '⚠ घेरे से बाहर! वापस जाओ';
  document.body.appendChild(warnEl);

  function onZone(z) {
    zoneR = z.r;
    zoneWall.scale.set(z.r, 1, z.r);
    zoneWall.visible = true;
    var t;
    if (z.shrinking) t = 'घेरा सिकुड़ रहा है: ' + z.left + ' सेकंड';
    else if (z.phase === 0) t = 'घेरा शुरू होगा: ' + z.left + ' सेकंड';
    else if (z.left > 0) t = 'अगला घेरा: ' + z.left + ' सेकंड';
    else t = 'आखिरी घेरा';
    zoneTxt.textContent = t;
    zoneTxt.style.display = 'block';
  }

  function hideZoneUI() {
    zoneWall.visible = false;
    zoneTxt.style.display = 'none';
    warnEl.style.display = 'none';
  }

  // combat.js और minimap.js इन्हें इस्तेमाल करती हैं
  window.mbWorld = {
    getYaw: function () { return aimYaw(); },
    getMap: function () {
      return { player: player, others: others, buildings: buildings,
               camYaw: camYaw, playing: playing, zoneR: zoneR };
    },
    addTracer: addTracer,
    setFiring: function (f) { firing = f; },
    setAlive: function (a) { alive = a; if (player) player.visible = a; },
    hideOther: function (id) { if (others[id]) others[id].mesh.visible = false; }
  };

  window.startWorld = function (data) {
    clearAll();
    var mine = data.players[myId];
    if (!mine) return;
    player = makePlayer(mine.color, mine.name);
    player.position.set(mine.x, 0, mine.z);
    scene.add(player);
    for (var id in data.players) addOther(data.players[id]);
    camYaw = 0;
    alive = true;
    firing = false;
    playing = true;
    zoneR = 150;
    zoneWall.scale.set(150, 1, 150);
    zoneWall.visible = true;
    joyZone.style.display = 'block';
  };

  window.stopWorld = function () {
    playing = false;
    firing = false;
    clearAll();
    joyZone.style.display = 'none';
    hitEl.style.display = 'none';
    hideZoneUI();
    if (window.mbCombatHide) window.mbCombatHide();
  };

  if (socket) {
    socket.on('playerMoved', function (d) {
      var o = others[d.id];
      if (o) { o.tx = d.x; o.tz = d.z; o.tr = d.ry; }
    });
    socket.on('playerLeft', function (id) {
      if (others[id]) { scene.remove(others[id].mesh); delete others[id]; }
    });
    socket.on('hpUpdate', function (d) {
      if (d.id !== myId && others[d.id]) others[d.id].flash = 0.2;
      if (d.by === myId) showHit(d.hp);
    });
    socket.on('zone', function (z) { if (playing) onZone(z); });
    socket.on('gameOver', function () { hideZoneUI(); });
  }

  // जॉयस्टिक
  var joyId = null;
  function setJoy(t) {
    var r = joyZone.getBoundingClientRect();
    var dx = t.clientX - (r.left + r.width / 2);
    var dy = t.clientY - (r.top + r.height / 2);
    var d = Math.hypot(dx, dy);
    if (d > 50) { dx = dx / d * 50; dy = dy / d * 50; }
    joyKnob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    joy.x = dx / 50;
    joy.y = -dy / 50;
  }
  function endJoy(e) {
    for (var i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyId) {
        joyId = null; joy.x = 0; joy.y = 0;
        joyKnob.style.transform = 'translate(0px,0px)';
      }
    }
  }
  joyZone.addEventListener('touchstart', function (e) {
    e.preventDefault();
    joyId = e.changedTouches[0].identifier;
    setJoy(e.changedTouches[0]);
  }, { passive: false });
  joyZone.addEventListener('touchmove', function (e) {
    e.preventDefault();
    for (var i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyId) setJoy(e.changedTouches[i]);
    }
  }, { passive: false });
  joyZone.addEventListener('touchend', endJoy);
  joyZone.addEventListener('touchcancel', endJoy);

  // कैमरा घुमाना (दाएँ हिस्से पर घसीटो)
  var lookId = null, lookX = 0, lookY = 0;
  canvas.addEventListener('touchstart', function (e) {
    if (!playing) return;
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (lookId === null && t.clientX > window.innerWidth * 0.4) {
        lookId = t.identifier; lookX = t.clientX; lookY = t.clientY;
      }
    }
  }, { passive: true });
  canvas.addEventListener('touchmove', function (e) {
    if (!playing) return;
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (t.identifier === lookId) {
        camYaw -= (t.clientX - lookX) * 0.006;
        camPitch += (t.clientY - lookY) * 0.006;
        camPitch = Math.max(0.1, Math.min(1.2, camPitch));
        lookX = t.clientX; lookY = t.clientY;
      }
    }
  }, { passive: true });
  function endLook(e) {
    for (var i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookId) lookId = null;
    }
  }
  canvas.addEventListener('touchend', endLook);
  canvas.addEventListener('touchcancel', endLook);

  // मुख्य लूप
  var last = performance.now();
  var lastSend = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    updateTracers(dt);
    if (!playing || !player) return;

    var vx = 0, vz = 0;
    if (alive) {
      var fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
      var rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
      vx = (fx * joy.y + rx * joy.x) * 7;
      vz = (fz * joy.y + rz * joy.x) * 7;
      var nx = player.position.x + vx * dt;
      var nz = player.position.z + vz * dt;
      if (!nearBuilding(nx, player.position.z, 0.5)) player.position.x = nx;
      if (!nearBuilding(player.position.x, nz, 0.5)) player.position.z = nz;
      player.position.x = Math.max(-190, Math.min(190, player.position.x));
      player.position.z = Math.max(-190, Math.min(190, player.position.z));

      var target = null;
      if (firing) {
        var a = aimYaw();
        target = Math.atan2(-Math.sin(a), -Math.cos(a));
      } else if (Math.abs(vx) + Math.abs(vz) > 0.1) {
        target = Math.atan2(vx, vz);
      }
      if (target !== null) {
        var diff = target - player.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        player.rotation.y += diff * Math.min(1, dt * 12);
      }
      if (socket && now - lastSend > 66) {
        lastSend = now;
        socket.emit('move', { x: player.position.x, z: player.position.z, ry: player.rotation.y });
      }
      warnEl.style.display =
        (Math.hypot(player.position.x, player.position.z) > zoneR) ? 'block' : 'none';
    } else {
      warnEl.style.display = 'none';
    }
    player.visible = alive;

    var k = 1 - Math.pow(0.0005, dt);
    for (var id in others) {
      var o = others[id];
      o.mesh.position.x += (o.tx - o.mesh.position.x) * k;
      o.mesh.position.z += (o.tz - o.mesh.position.z) * k;
      var df = o.tr - o.mesh.rotation.y;
      while (df > Math.PI) df -= Math.PI * 2;
      while (df < -Math.PI) df += Math.PI * 2;
      o.mesh.rotation.y += df * k;
      var body = o.mesh.children[0];
      if (o.flash > 0) {
        o.flash -= dt;
        body.material.color.setHex(0xffffff);
      } else {
        body.material.color.setHex(o.base);
      }
    }

    var cfx = -Math.sin(camYaw), cfz = -Math.cos(camYaw);
    camera.position.set(
      player.position.x + Math.sin(camYaw) * Math.cos(camPitch) * 10,
      1.5 + Math.sin(camPitch) * 10,
      player.position.z + Math.cos(camYaw) * Math.cos(camPitch) * 10);
    camera.lookAt(player.position.x + cfx * 8, 1.5, player.position.z + cfz * 8);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(loop);

  window.addEventListener('resize', function () {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  });

  // लड़ाई वाली फाइल लोड करो
  var cs = document.createElement('script');
  cs.src = 'combat.js?v=80';
  document.body.appendChild(cs);

  // मिनी-मैप वाली फाइल लोड करो
  var ms = document.createElement('script');
  ms.src = 'minimap.js?v=91';
  document.body.appendChild(ms);
})();
