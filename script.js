// ==================== FIREBASE ====================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore, collection, getDocs, addDoc, deleteDoc, doc, query, orderBy, limit
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDOuyzak0S7i19CXUbyWMdObS7jViCZrws",
  authDomain: "misioneros-y-canibales.firebaseapp.com",
  projectId: "misioneros-y-canibales",
  storageBucket: "misioneros-y-canibales.firebasestorage.app",
  messagingSenderId: "73500207421",
  appId: "1:73500207421:web:d168894d14d8e369b67d54"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const RANKING_COL = "ranking";

// ==================== ESTADO ====================
let state = {
  leftM: 3,
  leftC: 3,
  rightM: 0,
  rightC: 0,
  boatSide: 'left',
  moves: 0,
  gameOver: false
};

let playerName = '';

// ==================== SONIDOS (Web Audio API) ====================
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playTone(freq, duration, type, volume) {
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type || 'sine';
  osc.frequency.value = freq;
  gain.gain.value = volume || 0.15;
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function playNoise(duration, volume) {
  const bufferSize = audioCtx.sampleRate * duration;
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * 0.5;
  }
  const source = audioCtx.createBufferSource();
  source.buffer = buffer;
  const gain = audioCtx.createGain();
  gain.gain.value = volume || 0.06;
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  source.connect(gain);
  gain.connect(audioCtx.destination);
  source.start();
}

const SFX = {
  start: function() {
    playTone(523, 0.12, 'sine', 0.12);
    setTimeout(() => playTone(659, 0.12, 'sine', 0.12), 100);
    setTimeout(() => playTone(784, 0.2, 'sine', 0.15), 200);
  },
  move: function() {
    playTone(440, 0.08, 'sine', 0.1);
    setTimeout(() => playTone(520, 0.12, 'sine', 0.1), 60);
    playNoise(0.3, 0.03);
  },
  error: function() {
    playTone(200, 0.15, 'square', 0.08);
    setTimeout(() => playTone(180, 0.2, 'square', 0.08), 120);
  },
  win: function() {
    var notes = [523, 587, 659, 784, 1047];
    notes.forEach(function(n, i) {
      setTimeout(() => playTone(n, 0.25, 'sine', 0.13), i * 120);
    });
  },
  lose: function() {
    playTone(330, 0.3, 'sawtooth', 0.06);
    setTimeout(() => playTone(262, 0.3, 'sawtooth', 0.06), 250);
    setTimeout(() => playTone(196, 0.5, 'sawtooth', 0.06), 500);
  },
  restart: function() {
    playTone(600, 0.08, 'triangle', 0.1);
    setTimeout(() => playTone(800, 0.12, 'triangle', 0.1), 80);
  }
};

// ==================== DOM ====================
const nameScreen = document.getElementById('name-screen');
const gameWrapper = document.getElementById('game-wrapper');
const nameInput = document.getElementById('player-name-input');
const nameError = document.getElementById('name-error');
const playerNameDisplay = document.getElementById('player-name-display');
const statusEl = document.getElementById('status');
const movesEl = document.getElementById('moves');
const boatSideEl = document.getElementById('boat-side');
const leftPeopleEl = document.getElementById('left-people');
const rightPeopleEl = document.getElementById('right-people');
const boatEl = document.getElementById('boat');
const boatPassengersEl = document.getElementById('boat-passengers');
const rankingEmpty = document.getElementById('ranking-empty');
const rankingTable = document.getElementById('ranking-table');
const rankingTbody = document.getElementById('ranking-tbody');

const buttons = {
  '1m': document.getElementById('btn-1m'),
  '2m': document.getElementById('btn-2m'),
  '1c': document.getElementById('btn-1c'),
  '2c': document.getElementById('btn-2c'),
  '1m1c': document.getElementById('btn-1m1c')
};

// Enter para iniciar
nameInput.addEventListener('keydown', function(e) {
  if (e.key === 'Enter') startGame();
});

// ==================== NOMBRE / INICIO ====================
function startGame() {
  const name = nameInput.value.trim();
  if (!name) {
    nameError.classList.add('visible');
    nameInput.classList.add('shake');
    setTimeout(() => nameInput.classList.remove('shake'), 400);
    return;
  }
  playerName = name;
  nameScreen.classList.add('hidden');
  gameWrapper.classList.remove('hidden');
  playerNameDisplay.textContent = playerName;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  SFX.start();
  initGame();
  renderRanking();
}

// Exponer startGame globalmente
window.startGame = startGame;

// ==================== REGLAS ====================
function toggleRules() {
  document.getElementById('rules-body').classList.toggle('collapsed');
  document.getElementById('rules-toggle').classList.toggle('collapsed');
}
window.toggleRules = toggleRules;

// ==================== JUEGO ====================
function initGame() {
  state = {
    leftM: 3, leftC: 3,
    rightM: 0, rightC: 0,
    boatSide: 'left',
    moves: 0,
    gameOver: false
  };
  setStatus('Selecciona quien cruza el rio.', '');
  SFX.restart();
  render();
}
window.initGame = initGame;

function setStatus(msg, cls) {
  statusEl.textContent = msg;
  statusEl.className = 'status' + (cls ? ' ' + cls : '');
}

function isValid(lm, lc, rm, rc) {
  if (lm > 0 && lc > lm) return false;
  if (rm > 0 && rc > rm) return false;
  return true;
}

function canMove(m, c) {
  if (state.boatSide === 'left') {
    return state.leftM >= m && state.leftC >= c;
  }
  return state.rightM >= m && state.rightC >= c;
}

function checkWin() {
  return state.rightM === 3 && state.rightC === 3;
}

function move(m, c) {
  if (state.gameOver || !canMove(m, c)) return;

  let nLM, nLC, nRM, nRC;
  if (state.boatSide === 'left') {
    nLM = state.leftM - m; nLC = state.leftC - c;
    nRM = state.rightM + m; nRC = state.rightC + c;
  } else {
    nLM = state.leftM + m; nLC = state.leftC + c;
    nRM = state.rightM - m; nRC = state.rightC - c;
  }

  if (!isValid(nLM, nLC, nRM, nRC)) {
    SFX.error();
    setStatus('Movimiento invalido! Los canibales superan a los misioneros.', 'error');
    setTimeout(() => {
      if (!state.gameOver) {
        const side = state.boatSide === 'left' ? 'izquierda' : 'derecha';
        setStatus('Bote en orilla ' + side + '. Elige quien cruza.', '');
      }
    }, 2000);
    return;
  }

  state.leftM = nLM; state.leftC = nLC;
  state.rightM = nRM; state.rightC = nRC;
  state.boatSide = state.boatSide === 'left' ? 'right' : 'left';
  state.moves++;
  SFX.move();

  if (checkWin()) {
    state.gameOver = true;
    SFX.win();
    setStatus('Victoria! ' + playerName + ' cruzo a todos en ' + state.moves + ' movimientos!', 'win');
    saveToRanking(playerName, state.moves);
    render();
    return;
  }

  if (!isValid(state.leftM, state.leftC, state.rightM, state.rightC)) {
    state.gameOver = true;
    SFX.lose();
    setStatus('Derrota! Los canibales se comieron a los misioneros.', 'lose');
    render();
    return;
  }

  const side = state.boatSide === 'left' ? 'izquierda' : 'derecha';
  setStatus('Bote en orilla ' + side + '. Elige quien cruza.', '');
  render();
}
window.move = move;

// ==================== RENDER ====================
function render() {
  movesEl.textContent = state.moves;
  boatSideEl.textContent = state.boatSide === 'left' ? 'Izquierda' : 'Derecha';
  leftPeopleEl.innerHTML = renderPeople(state.leftM, state.leftC);
  rightPeopleEl.innerHTML = renderPeople(state.rightM, state.rightC);
  boatEl.className = 'boat ' + state.boatSide;
  boatPassengersEl.innerHTML = '';
  updateButtons();
}

function renderPeople(missionaries, cannibals) {
  let html = '';
  for (let i = 0; i < missionaries; i++) {
    html += '<div class="person missionary">'
      + '<span class="person-icon">🙏</span>'
      + '<span class="person-label">Misionero</span>'
      + '</div>';
  }
  for (let i = 0; i < cannibals; i++) {
    html += '<div class="person cannibal">'
      + '<span class="person-icon">👹</span>'
      + '<span class="person-label">Canibal</span>'
      + '</div>';
  }
  return html;
}

function updateButtons() {
  const disabled = state.gameOver;
  [
    { key: '1m', m: 1, c: 0 },
    { key: '2m', m: 2, c: 0 },
    { key: '1c', m: 0, c: 1 },
    { key: '2c', m: 0, c: 2 },
    { key: '1m1c', m: 1, c: 1 }
  ].forEach(({ key, m, c }) => {
    buttons[key].disabled = disabled || !canMove(m, c);
  });
}

// ==================== RANKING (Firestore) ====================
async function saveToRanking(name, moves) {
  try {
    await addDoc(collection(db, RANKING_COL), {
      name: name,
      moves: moves,
      timestamp: Date.now()
    });
    await renderRanking();
  } catch (e) {
    console.error("Error guardando ranking:", e);
  }
}

async function getRanking() {
  try {
    const q = query(collection(db, RANKING_COL), orderBy("moves", "asc"), limit(10));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (e) {
    console.error("Error leyendo ranking:", e);
    return [];
  }
}

async function renderRanking() {
  rankingTbody.innerHTML = '<tr><td colspan="3" style="text-align:center;opacity:.6;">Cargando...</td></tr>';
  rankingTable.classList.remove('hidden');
  rankingEmpty.classList.add('hidden');

  const ranking = await getRanking();

  if (ranking.length === 0) {
    rankingEmpty.classList.remove('hidden');
    rankingTable.classList.add('hidden');
    return;
  }

  rankingEmpty.classList.add('hidden');
  rankingTable.classList.remove('hidden');

  const medals = ['🥇', '🥈', '🥉'];
  let html = '';
  ranking.forEach(function(entry, i) {
    const pos = i < 3
      ? '<span class="rank-medal">' + medals[i] + '</span>'
      : '<span class="rank-number">' + (i + 1) + '</span>';
    const deleteBtn = adminLoggedIn
      ? '<td><button class="rank-delete-btn" onclick="adminDeleteEntry(\'' + entry.id + '\')">✕</button></td>'
      : '';
    html += '<tr>'
      + '<td>' + pos + '</td>'
      + '<td class="rank-name">' + escapeHtml(entry.name) + '</td>'
      + '<td class="rank-moves">' + entry.moves + '</td>'
      + deleteBtn
      + '</tr>';
  });
  rankingTbody.innerHTML = html;
}

function escapeHtml(text) {
  const d = document.createElement('div');
  d.textContent = text;
  return d.innerHTML;
}

// Cargar ranking al inicio
renderRanking();

// ==================== ADMIN ====================
async function hashStr(str) {
  const buf = await crypto.subtle.digest('SHA-256',
    new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, '0')).join('');
}

const ADMIN_USER_HASH = '8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918';
const ADMIN_PASS_HASH = '2db4015712fa759d9a7c50e4656f1d5fa7008c8a643507779aab42f7a1603add';

let adminLoggedIn = false;

const adminPanel = document.getElementById('admin-panel');
const adminLoginEl = document.getElementById('admin-login');
const adminActionsEl = document.getElementById('admin-actions');
const adminErrorEl = document.getElementById('admin-error');
const adminUserInput = document.getElementById('admin-user');
const adminPassInput = document.getElementById('admin-pass');

function toggleAdminPanel() {
  adminPanel.classList.toggle('hidden');
  if (!adminLoggedIn) {
    adminLoginEl.classList.remove('hidden');
    adminActionsEl.classList.add('hidden');
    adminErrorEl.classList.add('hidden');
    adminUserInput.value = '';
    adminPassInput.value = '';
  }
}
window.toggleAdminPanel = toggleAdminPanel;

async function adminLogin() {
  const user = adminUserInput.value.trim();
  const pass = adminPassInput.value;
  const userHash = await hashStr(user);
  const passHash = await hashStr(pass);

  if (userHash === ADMIN_USER_HASH && passHash === ADMIN_PASS_HASH) {
    adminLoggedIn = true;
    adminLoginEl.classList.add('hidden');
    adminActionsEl.classList.remove('hidden');
    adminErrorEl.classList.add('hidden');
    renderRanking();
  } else {
    adminErrorEl.classList.remove('hidden');
  }
}
window.adminLogin = adminLogin;

async function adminClearRanking() {
  if (!adminLoggedIn) return;
  try {
    const snap = await getDocs(collection(db, RANKING_COL));
    const deletions = snap.docs.map(d => deleteDoc(doc(db, RANKING_COL, d.id)));
    await Promise.all(deletions);
    SFX.restart();
    renderRanking();
  } catch (e) {
    console.error("Error borrando ranking:", e);
  }
}
window.adminClearRanking = adminClearRanking;

async function adminDeleteEntry(docId) {
  if (!adminLoggedIn) return;
  try {
    await deleteDoc(doc(db, RANKING_COL, docId));
    SFX.restart();
    renderRanking();
  } catch (e) {
    console.error("Error borrando entrada:", e);
  }
}
window.adminDeleteEntry = adminDeleteEntry;

function adminLogout() {
  adminLoggedIn = false;
  adminLoginEl.classList.remove('hidden');
  adminActionsEl.classList.add('hidden');
  adminPanel.classList.add('hidden');
  adminUserInput.value = '';
  adminPassInput.value = '';
}
window.adminLogout = adminLogout;

adminPassInput.addEventListener('keydown', function(e) {
  if (e.key === 'Enter') adminLogin();
});
