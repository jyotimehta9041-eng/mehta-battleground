// MEHTA BATTLEGROUND - minimap.js (गोल नक्शा)
(function () {
  if (!window.mbWorld || !window.mbWorld.getMap) return;

  var SIZE = 240, RANGE = 60, SCALE = (SIZE / 2) / RANGE;
  var cv = document.createElement('canvas');
  cv.width = SIZE;
  cv.height = SIZE;
  cv.style.cssText = 'position:fixed;top:60px;left:8px;width:110px;height:110px;' +
    'border-radius:50%;border:2px solid #fff;background:rgba(0,0,0,0.35);' +
    'z-index:5;pointer-events:none;display:none;';
  document.body.appendChild(cv);
  var c = cv.getContext('2d');

  function hex(n) { return '#' + ('000000' + n.toString(16)).slice(-6); }

  function draw() {
    requestAnimationFrame(draw);
    var m = window.mbWorld.getMap();
    if (!m.playing || !m.player) { cv.style.display = 'none'; return; }
    cv.style.display = 'block';

    var px = m.player.position.x, pz = m.player.position.z;
    var s = Math.sin(m.camYaw), co = Math.cos(m.camYaw);
    var half = SIZE / 2;

    // दुनिया की जगह से नक्शे की जगह (ऊपर = जिधर कैमरा देखता है)
    function pt(wx, wz) {
      var dx = wx - px, dz = wz - pz;
      return { x: half + (dx * co - dz * s) * SCALE, y: half + (dx * s + dz * co) * SCALE };
    }

    c.clearRect(0, 0, SIZE, SIZE);
    c.save();
    c.beginPath();
    c.arc(half, half, half - 2, 0, Math.PI * 2);
    c.clip();

    c.fillStyle = 'rgba(70,130,60,0.9)';
    c.fillRect(0, 0, SIZE, SIZE);

    // सड़क
    var a = pt(-4, -200), b = pt(4, -200), d = pt(-4, 200), e = pt(4, 200);
    c.fillStyle = 'rgba(95,95,95,0.95)';
    c.beginPath();
    c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(e.x, e.y); c.lineTo(d.x, d.y);
    c.closePath();
    c.fill();

    // इमारतें
    m.buildings.forEach(function (bd) {
      var p1 = pt(bd.x - bd.w / 2, bd.z - bd.d / 2);
      var p2 = pt(bd.x + bd.w / 2, bd.z - bd.d / 2);
      var p3 = pt(bd.x + bd.w / 2, bd.z + bd.d / 2);
      var p4 = pt(bd.x - bd.w / 2, bd.z + bd.d / 2);
      c.fillStyle = hex(bd.c);
      c.beginPath();
      c.moveTo(p1.x, p1.y); c.lineTo(p2.x, p2.y); c.lineTo(p3.x, p3.y); c.lineTo(p4.x, p4.y);
      c.closePath();
      c.fill();
    });

    // दूसरे खिलाड़ी (रंगीन बिंदु)
    for (var id in m.others) {
      var o = m.others[id];
      if (!o.mesh.visible) continue;
      var p = pt(o.mesh.position.x, o.mesh.position.z);
      c.fillStyle = hex(o.base);
      c.beginPath();
      c.arc(p.x, p.y, 8, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#fff';
      c.lineWidth = 2;
      c.stroke();
    }

    // तुम: पीला तीर, नोक उधर जिधर खिलाड़ी का मुँह है
    var ry = m.player.rotation.y;
    // खिलाड़ी का आगे वाला दिशा-सदिश (sin ry, cos ry) नक्शे में बदलो
    var fx = Math.sin(ry), fz = Math.cos(ry);
    var tx = fx * co - fz * s;
    var ty = fx * s + fz * co;
    var ang = Math.atan2(tx, -ty);
    c.save();
    c.translate(half, half);
    c.rotate(ang);
    c.fillStyle = '#ffd400';
    c.strokeStyle = '#000';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, -14); c.lineTo(10, 11); c.lineTo(0, 6); c.lineTo(-10, 11);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();

    c.restore();
  }
  requestAnimationFrame(draw);
})();
