// MEHTA BATTLEGROUND - combat.js (गोली, हेल्थ, जीत)
(function () {
  if (typeof socket === 'undefined' || !socket || !window.mbWorld) return;

  var hp = 100, ammo = 30, reloading = false, alive = true, active = false;
  var firing = false, fireId = null;

  function mk(css, text) {
    var d = document.createElement('div');
    d.style.cssText = css;
    if (text) d.textContent = text;
    document.body.appendChild(d);
    return d;
  }

  var fireBtn = mk('position:fixed;right:40px;bottom:30px;width:90px;height:90px;border-radius:50%;' +
    'background:rgba(229,57,53,0.85);border:3px solid #fff;color:#fff;font:bold 17px sans-serif;' +
    'line-height:84px;text-align:center;z-index:6;display:none;touch-action:none;', 'FIRE');
  var reloadBtn = mk('position:fixed;right:145px;bottom:30px;width:60px;height:60px;border-radius:50%;' +
    'background:rgba(30,136,229,0.85);border:3px solid #fff;color:#fff;font:bold 22px sans-serif;' +
    'line-height:54px;text-align:center;z-index:6;display:none;touch-action:none;', 'R');
  var hpWrap = mk('position:fixed;top:10px;left:50%;margin-left:-100px;width:200px;z-index:5;' +
    'display:none;text-align:center;');
  var hpBar = document.createElement('div');
  hpBar.style.cssText = 'height:16px;border-radius:8px;background:rgba(0,0,0,0.55);' +
    'border:2px solid #fff;overflow:hidden;';
  var hpFill = document.createElement('div');
  hpFill.style.cssText = 'height:100%;width:100%;background:#4caf50;';
  hpBar.appendChild(hpFill);
  hpWrap.appendChild(hpBar);
  var ammoTxt = document.createElement('div');
  ammoTxt.style.cssText = 'color:#fff;font:bold 15px sans-serif;text-shadow:0 0 4px #000;margin-top:3px;';
  hpWrap.appendChild(ammoTxt);

  var cross = mk('position:fixed;left:50%;top:50%;margin:-12px 0 0 -12px;width:24px;height:24px;' +
    'z-index:4;display:none;pointer-events:none;color:#fff;font:bold 24px sans-serif;' +
    'line-height:24px;text-align:center;text-shadow:0 0 3px #000;', '+');
  var msg = mk('position:fixed;left:50%;top:22%;transform:translateX(-50%);color:#fff;' +
    'font:bold 20px sans-serif;text-shadow:0 0 6px #000;z-index:20;display:none;text-align:center;' +
    'padding:6px 14px;background:rgba(0,0,0,0.5);border-radius:10px;');
  var endScr = mk('position:fixed;top:0;left:0;width:100%;height:100%;z-index:70;display:none;' +
    'flex-direction:column;align-items:center;justify-content:center;background:rgba(0,0,0,0.75);' +
    'color:#ffb300;font:bold 32px sans-serif;text-align:center;');
  var endTitle = document.createElement('div');
  var endSub = document.createElement('div');
  endSub.style.cssText = 'font-size:16px;color:#fff;margin-top:12px;';
  endScr.appendChild(endTitle);
  endScr.appendChild(endSub);

  function bars() {
    hpFill.style.width = Math.max(0, hp) + '%';
    hpFill.style.background = hp > 60 ? '#4caf50' : (hp > 30 ? '#ffb300' : '#e53935');
    ammoTxt.textContent = reloading ? 'Reload...' : (ammo + ' / 30');
  }

  var msgTimer = null;
  function flash(t) {
    msg.textContent = t;
    msg.style.display = 'block';
    clearTimeout(msgTimer);
    msgTimer = setTimeout(function () { msg.style.display = 'none'; }, 2500);
  }

  function showUI(on) {
    var d = on ? 'block' : 'none';
    fireBtn.style.display = d;
    reloadBtn.style.display = d;
    hpWrap.style.display = d;
    cross.style.display = d;
    if (!on) { msg.style.display = 'none'; endScr.style.display = 'none'; }
  }

  window.mbCombatHide = function () {
    active = false;
    firing = false;
    showUI(false);
  };

  // FIRE बटन
  fireBtn.addEventListener('touchstart', function (e) {
    e.preventDefault();
    fireId = e.changedTouches[0].identifier;
    firing = true;
    window.mbWorld.setFiring(true);
    fireBtn.style.background = 'rgba(255,120,100,0.95)';
  }, { passive: false });
  function endFire(e) {
    for (var i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === fireId) {
        firing = false;
        fireId = null;
        window.mbWorld.setFiring(false);
        fireBtn.style.background = 'rgba(229,57,53,0.85)';
      }
    }
  }
  fireBtn.addEventListener('touchend', endFire);
  fireBtn.addEventListener('touchcancel', endFire);

  reloadBtn.addEventListener('touchstart', function (e) {
    e.preventDefault();
    if (active && alive) socket.emit('reload');
  }, { passive: false });

  // दबाए रखने पर लगातार गोली
  setInterval(function () {
    if (active && alive && firing && !reloading && ammo > 0) {
      socket.emit('shoot', { aim: window.mbWorld.getYaw() });
    }
  }, 240);

  // सर्वर के संदेश
  socket.on('gameStarted', function () {
    hp = 100; ammo = 30; reloading = false; alive = true; active = true;
    window.mbWorld.setAlive(true);
    bars();
    showUI(true);
  });
  socket.on('shot', function (d) { window.mbWorld.addTracer(d.x, d.z, d.dx, d.dz, d.len); });
  socket.on('hpUpdate', function (d) {
    if (d.id === myId) { hp = d.hp; bars(); flash('तुम्हें गोली लगी!'); }
  });
  socket.on('playerDied', function (d) {
    if (d.id === myId) {
      alive = false;
      firing = false;
      window.mbWorld.setFiring(false);
      window.mbWorld.setAlive(false);
      flash('तुम बाहर हो! ' + d.byName + ' ने मारा');
    } else {
      window.mbWorld.hideOther(d.id);
      flash(d.byName + ' ने ' + d.name + ' को मारा');
    }
  });
  socket.on('ammo', function (d) { ammo = d.ammo; reloading = d.reloading; bars(); });
  socket.on('gameOver', function (d) {
    endScr.style.display = 'flex';
    if (d.winnerId === myId) endTitle.textContent = 'तुम जीत गए! 🏆';
    else if (d.winnerId) endTitle.textContent = d.winnerName + ' जीता';
    else endTitle.textContent = 'मैच खत्म';
    endSub.textContent = 'कुछ सेकंड में कमरे की लॉबी में वापस...';
  });
  socket.on('disconnect', function () { window.mbCombatHide(); });
})();
