// MEHTA BATTLEGROUND - main.js (लॉबी)
function $(id) { return document.getElementById(id); }
function on(el, ev, fn) { if (el) el.addEventListener(ev, fn); }
function show(el, d) { if (el) el.style.display = d; }
function hexCss(n) { return '#' + ('000000' + n.toString(16)).slice(-6); }

var lobbyEl = $('lobby');
var menuPanel = $('menuPanel');
var roomPanel = $('roomPanel');
var nameInput = $('nameInput');
var codeInput = $('codeInput');
var errEl = $('err');
var err2El = $('err2');
var roomCodeEl = $('roomCode');
var plistEl = $('plist');
var roomInfoEl = $('roomInfo');
var startBtn = $('startBtn');

var myId = null;

function setStatus(t) { if (errEl) errEl.textContent = t; }

try {
  if (nameInput) nameInput.value = localStorage.getItem('mbName') || '';
} catch (e) {}

var socket = null;
try { socket = io(); } catch (e) { setStatus('सर्वर लाइब्रेरी नहीं मिली।'); }

function emit(name, data) {
  if (!socket || !socket.connected) {
    setStatus('सर्वर से नहीं जुड़ा। 30-50 सेकंड रुककर Refresh करो।');
    return false;
  }
  socket.emit(name, data);
  return true;
}

function readName() {
  var n = nameInput ? nameInput.value.trim() : '';
  try { localStorage.setItem('mbName', n); } catch (e) {}
  return n;
}

function showMenu() {
  show(menuPanel, 'block');
  show(roomPanel, 'none');
  show(lobbyEl, 'flex');
}

function showRoom() {
  show(menuPanel, 'none');
  show(roomPanel, 'block');
  show(lobbyEl, 'flex');
}

function showError(msg) {
  if (errEl) errEl.textContent = msg;
  if (err2El) err2El.textContent = msg;
}

function renderLobby(lobby) {
  if (!roomCodeEl || !plistEl) return;
  roomCodeEl.textContent = lobby.code;
  plistEl.innerHTML = '';
  lobby.players.forEach(function (p) {
    var row = document.createElement('div');
    var dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = hexCss(p.color);
    row.appendChild(dot);
    var label = p.name;
    if (p.id === lobby.hostId) label += ' (मालिक)';
    if (p.id === myId) label += ' (तुम)';
    row.appendChild(document.createTextNode(label));
    plistEl.appendChild(row);
  });
  if (roomInfoEl) {
    roomInfoEl.textContent = lobby.players.length + ' / ' + lobby.max +
      ' खिलाड़ी | शुरू करने के लिए कम से कम ' + lobby.min + ' चाहिए';
  }
  var isHost = lobby.hostId === myId;
  if (startBtn) {
    startBtn.style.display = isHost ? 'inline-block' : 'none';
    if (isHost && lobby.players.length < lobby.min) startBtn.classList.add('off');
    else startBtn.classList.remove('off');
  }
}

on($('createBtn'), 'click', function () {
  setStatus('');
  emit('createRoom', { name: readName() });
});

on($('joinBtn'), 'click', function () {
  setStatus('');
  var code = codeInput ? codeInput.value.trim().toUpperCase() : '';
  if (code.length !== 4) { setStatus('4 अक्षर का कोड डालो।'); return; }
  emit('joinRoom', { name: readName(), code: code });
});

on(startBtn, 'click', function () {
  if (err2El) err2El.textContent = '';
  emit('startGame');
});

on($('leaveBtn'), 'click', function () {
  if (socket) socket.emit('leaveRoom');
  if (window.stopWorld) window.stopWorld();
  showMenu();
});

if (socket) {
  socket.on('connect', function () { setStatus('सर्वर से जुड़ गए ✓'); });
  socket.on('connect_error', function () { setStatus('सर्वर से जुड़ नहीं पा रहे। रुको...'); });
  socket.on('disconnect', function () {
    if (window.stopWorld) window.stopWorld();
    showMenu();
    setStatus('कनेक्शन टूट गया। Refresh करो।');
  });
  socket.on('errorMsg', function (m) { showError(m); });
  socket.on('roomJoined', function (d) {
    myId = d.id;
    showRoom();
    renderLobby(d.lobby);
  });
  socket.on('lobbyUpdate', function (l) { renderLobby(l); });
  socket.on('lobbyReset', function (d) {
    if (window.stopWorld) window.stopWorld();
    showRoom();
    renderLobby(d.lobby);
  });
  socket.on('gameStarted', function (d) {
    show(lobbyEl, 'none');
    if (window.startWorld) window.startWorld(d);
  });
}

showMenu();
setStatus('लोड हुआ...');
