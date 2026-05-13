/* ============================================
   PIRATE HARBOR TREASURE HUNT — SCRIPT.JS
   ============================================ */

'use strict';

/* ── GAME STATE ───────────────────────────── */
const state = {
  playerName: '',
  currentStation: 0,
  completedStations: [],
  failed: false,
  soundOn: false,
  boatX: 0, boatY: 0,
  boatTargetX: 0, boatTargetY: 0,
  boatAnimating: false,
  stationPositions: [],
  canvasW: 0, canvasH: 0,
};

/* ── STATIONS CONFIG ──────────────────────── */
const STATIONS = [
  {
    id: 1,
    name: "Lighthouse of Memory",
    icon: "🏮",
    story: "The ancient lighthouse keeper guards a secret passage. The fog of ages veils the truth — only those with true knowledge may pass.",
    question: "In what city is the Kotka Harbor located?",
    answer: "kotka",
    successMsg: "The lighthouse shines its blessing upon your path!",
    errorMsg: "The keeper shakes their head... Seek the truth and try again.",
  },
  {
    id: 2,
    name: "Boatbuilder's Dock",
    icon: "⚒️",
    story: "Old Matti, the master craftsman, eyes you with suspicion. He has shaped every vessel that ever sailed these waters. Earn his trust.",
    question: "How many anchors does a traditional tall ship carry? (Hint: it's a small number)",
    answer: ["2", "two"],
    successMsg: "Matti nods and stamps your charter. The dock opens!",
    errorMsg: "Old Matti crosses his arms. The workshop stays locked — try again.",
  },
  {
    id: 3,
    name: "Final Harbor Gate",
    icon: "🚪",
    story: "The legendary Harbor Gate stands between you and the treasure. One last riddle echoes across the water, carried by the wind itself.",
    question: "What do pirates say when they agree with something? (3 words, starts with 'Aye')",
    answer: ["aye aye captain", "aye, aye, captain", "aye aye, captain"],
    successMsg: "The gates swing open! The treasure is yours, brave sailor!",
    errorMsg: "The gate rumbles but holds. Answer wisely and try once more.",
  },
];

/* ── CANVAS VARIABLES ─────────────────────── */
let canvas, ctx;
let boatAnimFrame = null;
let waveOffset = 0;
let animRunning = false;

/* ── AUDIO ────────────────────────────────── */
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;
let oceanNode = null;

function createOceanSound() {
  if (!AudioCtx) return;
  audioCtx = new AudioCtx();
  const bufferSize = 2 * audioCtx.sampleRate;
  const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const output = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) output[i] = Math.random() * 2 - 1;

  const whiteNoise = audioCtx.createBufferSource();
  whiteNoise.buffer = noiseBuffer;
  whiteNoise.loop = true;

  // Low-pass filter → ocean feel
  const lp = audioCtx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 400;

  const lfo = audioCtx.createOscillator();
  lfo.frequency.value = 0.08;
  const lfoGain = audioCtx.createGain();
  lfoGain.gain.value = 150;
  lfo.connect(lfoGain);
  lfoGain.connect(lp.frequency);
  lfo.start();

  const masterGain = audioCtx.createGain();
  masterGain.gain.value = 0.12;

  whiteNoise.connect(lp);
  lp.connect(masterGain);
  masterGain.connect(audioCtx.destination);
  whiteNoise.start();
  oceanNode = masterGain;
}

function toggleSound() {
  state.soundOn = !state.soundOn;
  const btns = document.querySelectorAll('#sound-toggle, .sound-toggle-map');
  btns.forEach(b => b.textContent = state.soundOn ? '🔊' : '🔇');

  if (state.soundOn) {
    if (!audioCtx) createOceanSound();
    else if (audioCtx.state === 'suspended') audioCtx.resume();
  } else {
    if (audioCtx && audioCtx.state === 'running') audioCtx.suspend();
  }
}

/* ── SCREEN MANAGEMENT ────────────────────── */
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => {
    s.classList.remove('active');
  });
  const target = document.getElementById(id);
  if (target) {
    // Small delay allows CSS transition to work
    requestAnimationFrame(() => {
      target.classList.add('active');
    });
  }
}

/* ── LOADING → ENTRY ──────────────────────── */
window.addEventListener('load', () => {
  document.getElementById('screen-loading').classList.add('active');
  // Restore session if exists
  const saved = sessionStorage.getItem('pirateState');
  if (saved) {
    try {
      const s = JSON.parse(saved);
      state.playerName = s.playerName || '';
      state.currentStation = s.currentStation || 0;
      state.completedStations = s.completedStations || [];
      state.failed = s.failed || false;
    } catch (e) { /* ignore */ }
  }

  setTimeout(() => {
    document.getElementById('screen-loading').classList.remove('active');
    if (state.playerName && !state.failed && state.currentStation > 0) {
      // Resume game
      startMapScreen();
    } else if (state.playerName && state.failed) {
      showParticipation();
    } else if (state.playerName && state.completedStations.length === 3) {
      showVictory();
    } else {
      showScreen('screen-entry');
      document.getElementById('player-name').focus();
    }
  }, 2800);
});

/* ── ENTRY SUBMIT ─────────────────────────── */
function beginJourney() {
  const input = document.getElementById('player-name');
  const name = input.value.trim();
  if (!name) {
    input.focus();
    input.style.borderColor = 'rgba(192,57,43,0.7)';
    input.style.boxShadow = '0 0 16px rgba(192,57,43,0.25)';
    setTimeout(() => {
      input.style.borderColor = '';
      input.style.boxShadow = '';
    }, 1200);
    return;
  }
  state.playerName = name;
  state.currentStation = 0;
  state.completedStations = [];
  state.failed = false;
  saveState();
  startMapScreen();
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('player-name')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') beginJourney();
  });
  document.getElementById('challenge-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitAnswer();
  });
});

/* ── MAP SCREEN ───────────────────────────── */
function startMapScreen() {
  document.getElementById('map-player-name').textContent = `Captain ${state.playerName}`;
  showScreen('screen-map');
  initCanvas();
  setTimeout(() => {
    moveBoatToStation(state.currentStation, true);
  }, 600);
}

function initCanvas() {
  canvas = document.getElementById('map-canvas');
  ctx = canvas.getContext('2d');
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
  animRunning = true;
  requestAnimationFrame(renderLoop);
}

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  state.canvasW = canvas.width;
  state.canvasH = canvas.height;
  computeStationPositions();
  // Reset boat to current position
  if (state.stationPositions.length) {
    const si = Math.max(0, Math.min(state.currentStation, state.stationPositions.length - 1));
    const sp = state.stationPositions[si];
    state.boatX = sp.x - 18;
    state.boatY = sp.y - 30;
  }
}

function computeStationPositions() {
  const W = state.canvasW, H = state.canvasH;
  // Positions as fractions of canvas, avoiding header & legend
  const topY = H * 0.25;
  const botY = H * 0.70;
  state.stationPositions = [
    { x: W * 0.18, y: topY + (botY - topY) * 0.8 },   // Station 1 – bottom-left
    { x: W * 0.50, y: topY + (botY - topY) * 0.2 },   // Station 2 – top-center
    { x: W * 0.82, y: topY + (botY - topY) * 0.75 },  // Station 3 – bottom-right
  ];
}

/* ── RENDER LOOP ──────────────────────────── */
function renderLoop(ts) {
  if (!animRunning) return;
  waveOffset = ts * 0.0003;
  drawMap();
  requestAnimationFrame(renderLoop);
}

function drawMap() {
  const W = state.canvasW, H = state.canvasH;
  ctx.clearRect(0, 0, W, H);

  // Ocean background
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, H);
  oceanGrad.addColorStop(0, '#03111f');
  oceanGrad.addColorStop(0.6, '#061e35');
  oceanGrad.addColorStop(1, '#0a2f50');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, W, H);

  // Grid lines (nautical chart style)
  drawNauticalGrid(W, H);

  // Ocean texture waves
  drawOceanWaves(W, H);

  // Compass rose
  drawCompassRose(W * 0.5, H * 0.5, Math.min(W, H) * 0.22);

  // Path between stations
  drawPath();

  // Stations
  state.stationPositions.forEach((pos, i) => drawStation(pos, i));

  // Boat
  drawBoat(state.boatX, state.boatY);
}

function drawNauticalGrid(W, H) {
  ctx.save();
  ctx.strokeStyle = 'rgba(14,79,130,0.18)';
  ctx.lineWidth = 0.8;
  ctx.setLineDash([6, 10]);
  const cols = 8, rows = 10;
  for (let i = 0; i <= cols; i++) {
    const x = (W / cols) * i;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  for (let j = 0; j <= rows; j++) {
    const y = (H / rows) * j;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}

function drawOceanWaves(W, H) {
  ctx.save();
  for (let row = 0; row < 6; row++) {
    const y = H * 0.15 + row * H * 0.14;
    ctx.beginPath();
    ctx.strokeStyle = `rgba(14,79,130,${0.06 + row * 0.012})`;
    ctx.lineWidth = 1.2;
    for (let x = 0; x <= W; x += 2) {
      const wy = y + Math.sin((x / W) * Math.PI * 4 + waveOffset * 2 + row) * 6;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawCompassRose(cx, cy, r) {
  ctx.save();
  ctx.globalAlpha = 0.06;
  // Outer circle
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#d4a843';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Inner circle
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.6, 0, Math.PI * 2);
  ctx.stroke();
  // Cardinal lines
  ctx.lineWidth = 1.5;
  const dirs = [0, 45, 90, 135, 180, 225, 270, 315];
  dirs.forEach(deg => {
    const rad = (deg - 90) * Math.PI / 180;
    const inner = deg % 90 === 0 ? r * 0.15 : r * 0.35;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * inner, cy + Math.sin(rad) * inner);
    ctx.lineTo(cx + Math.cos(rad) * r, cy + Math.sin(rad) * r);
    ctx.stroke();
  });
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = '#d4a843';
  ctx.font = `bold ${Math.max(10, r * 0.15)}px Cinzel, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('N', cx, cy - r * 1.12);
  ctx.fillText('S', cx, cy + r * 1.12);
  ctx.fillText('E', cx + r * 1.12, cy);
  ctx.fillText('W', cx - r * 1.12, cy);
  ctx.restore();
}

function drawPath() {
  const positions = state.stationPositions;
  if (positions.length < 2) return;
  ctx.save();

  // Dashed sea route
  ctx.setLineDash([8, 12]);
  ctx.strokeStyle = 'rgba(212,168,67,0.22)';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';

  ctx.beginPath();
  // Curved path through stations
  const cp1x = (positions[0].x + positions[1].x) / 2 + 30;
  const cp1y = (positions[0].y + positions[1].y) / 2 - 50;
  const cp2x = (positions[1].x + positions[2].x) / 2 - 30;
  const cp2y = (positions[1].y + positions[2].y) / 2 - 50;

  ctx.moveTo(positions[0].x, positions[0].y);
  ctx.quadraticCurveTo(cp1x, cp1y, positions[1].x, positions[1].y);
  ctx.quadraticCurveTo(cp2x, cp2y, positions[2].x, positions[2].y);
  ctx.stroke();

  // Completed segments
  if (state.completedStations.length > 0) {
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(26,122,74,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(positions[0].x, positions[0].y);
    if (state.completedStations.length >= 1) {
      ctx.quadraticCurveTo(cp1x, cp1y, positions[1].x, positions[1].y);
    }
    if (state.completedStations.length >= 2) {
      ctx.quadraticCurveTo(cp2x, cp2y, positions[2].x, positions[2].y);
    }
    ctx.stroke();
  }

  ctx.setLineDash([]);
  ctx.restore();
}

function drawStation(pos, index) {
  const done = state.completedStations.includes(index);
  const isCurrent = state.currentStation === index;
  const station = STATIONS[index];
  const r = Math.min(state.canvasW, state.canvasH) * 0.065;
  const pulse = Math.sin(waveOffset * 6 + index) * 0.08 + 1;

  ctx.save();

  // Glow for active station
  if (isCurrent && !done) {
    const grad = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, r * 2.5 * pulse);
    grad.addColorStop(0, 'rgba(212,168,67,0.3)');
    grad.addColorStop(1, 'transparent');
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r * 2.5 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
  }

  // Station island circle
  const circleGrad = ctx.createRadialGradient(pos.x - r * 0.2, pos.y - r * 0.2, 0, pos.x, pos.y, r);
  if (done) {
    circleGrad.addColorStop(0, '#256b42');
    circleGrad.addColorStop(1, '#1a4a2e');
  } else if (isCurrent) {
    circleGrad.addColorStop(0, '#2a5a8a');
    circleGrad.addColorStop(1, '#0e3a60');
  } else {
    circleGrad.addColorStop(0, '#162840');
    circleGrad.addColorStop(1, '#0a1a28');
  }

  ctx.beginPath();
  ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
  ctx.fillStyle = circleGrad;
  ctx.fill();

  // Border
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = done ? 'rgba(26,122,74,0.8)' : isCurrent ? 'rgba(212,168,67,0.9)' : 'rgba(255,255,255,0.15)';
  ctx.stroke();

  // Station icon (text)
  ctx.font = `${r * 0.85}px serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(station.icon, pos.x, pos.y + r * 0.04);

  // Station name label
  const labelY = pos.y + r + 16;
  ctx.font = `bold ${Math.max(10, r * 0.38)}px Cinzel, serif`;
  ctx.fillStyle = done ? '#5dd88a' : isCurrent ? '#f0c060' : 'rgba(255,255,255,0.4)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  // Background pill for label
  const labelText = station.name;
  const tw = ctx.measureText(labelText).width;
  const ph = 6, pv = 3;
  ctx.fillStyle = 'rgba(3,17,31,0.7)';
  roundRect(ctx, pos.x - tw/2 - ph, labelY - pv, tw + ph*2, r * 0.42 + pv*2, 4);
  ctx.fill();
  ctx.fillStyle = done ? '#5dd88a' : isCurrent ? '#f0c060' : 'rgba(255,255,255,0.4)';
  ctx.fillText(labelText, pos.x, labelY);

  // Check mark for done
  if (done) {
    ctx.font = `bold ${r * 0.55}px sans-serif`;
    ctx.fillStyle = '#5dd88a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Small checkmark badge
    ctx.beginPath();
    ctx.arc(pos.x + r * 0.72, pos.y - r * 0.72, r * 0.28, 0, Math.PI * 2);
    ctx.fillStyle = '#1a4a2e';
    ctx.fill();
    ctx.strokeStyle = '#5dd88a'; ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#5dd88a';
    ctx.font = `bold ${r * 0.32}px sans-serif`;
    ctx.fillText('✓', pos.x + r * 0.72, pos.y - r * 0.72);
  }

  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawBoat(bx, by) {
  ctx.save();
  const size = Math.min(state.canvasW, state.canvasH) * 0.055;
  const bobY = Math.sin(waveOffset * 5) * 3;
  const tilt = Math.sin(waveOffset * 3) * 0.08;

  ctx.translate(bx + size, by + size + bobY);
  ctx.rotate(tilt);

  // Shadow
  ctx.beginPath();
  ctx.ellipse(0, size * 0.7, size * 0.6, size * 0.12, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fill();

  // Hull
  ctx.beginPath();
  ctx.moveTo(-size * 0.7, 0);
  ctx.quadraticCurveTo(-size * 0.75, size * 0.5, -size * 0.2, size * 0.6);
  ctx.lineTo(size * 0.4, size * 0.6);
  ctx.quadraticCurveTo(size * 0.8, size * 0.4, size * 0.7, 0);
  ctx.closePath();
  ctx.fillStyle = '#5a3010';
  ctx.fill();
  ctx.strokeStyle = '#3a1e08'; ctx.lineWidth = 1.5; ctx.stroke();

  // Deck
  ctx.beginPath();
  ctx.rect(-size * 0.6, -size * 0.08, size * 1.2, size * 0.1);
  ctx.fillStyle = '#7a4a20';
  ctx.fill();

  // Mast
  ctx.beginPath();
  ctx.moveTo(0, -size * 1.1);
  ctx.lineTo(0, size * 0.0);
  ctx.strokeStyle = '#4a2808'; ctx.lineWidth = 3; ctx.stroke();

  // Sail
  ctx.beginPath();
  ctx.moveTo(0, -size * 1.05);
  ctx.quadraticCurveTo(size * 0.7, -size * 0.4, 0, -size * 0.05);
  ctx.fillStyle = 'rgba(242,232,208,0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(180,160,100,0.6)'; ctx.lineWidth = 1; ctx.stroke();

  // Pirate flag
  ctx.beginPath();
  ctx.moveTo(0, -size * 1.1);
  ctx.lineTo(size * 0.35, -size * 0.98);
  ctx.lineTo(size * 0.3, -size * 0.85);
  ctx.lineTo(0, -size * 0.95);
  ctx.fillStyle = '#1a1a1a';
  ctx.fill();

  // Skull on flag (simplified)
  ctx.beginPath();
  ctx.arc(size * 0.17, -size * 0.98, size * 0.07, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  ctx.restore();
}

/* ── BOAT ANIMATION ───────────────────────── */
function moveBoatToStation(stationIndex, instant = false) {
  if (stationIndex >= state.stationPositions.length) return;
  const pos = state.stationPositions[stationIndex];
  const targetX = pos.x - (Math.min(state.canvasW, state.canvasH) * 0.055);
  const targetY = pos.y - (Math.min(state.canvasW, state.canvasH) * 0.055);

  if (instant) {
    state.boatX = targetX;
    state.boatY = targetY;
    // Show station after small delay
    setTimeout(() => openStationModal(stationIndex), 800);
    return;
  }

  // Animated movement
  state.boatAnimating = true;
  const startX = state.boatX, startY = state.boatY;
  const duration = 1800;
  const startTime = performance.now();

  function animate(ts) {
    const elapsed = ts - startTime;
    const t = Math.min(elapsed / duration, 1);
    const ease = t < 0.5 ? 2*t*t : -1 + (4-2*t)*t; // ease-in-out

    state.boatX = startX + (targetX - startX) * ease;
    state.boatY = startY + (targetY - startY) * ease;

    if (t < 1) {
      boatAnimFrame = requestAnimationFrame(animate);
    } else {
      state.boatAnimating = false;
      // Station modal open after slight pause
      setTimeout(() => openStationModal(stationIndex), 500);
    }
  }

  boatAnimFrame = requestAnimationFrame(animate);
}

/* ── STATION MODAL ────────────────────────── */
function openStationModal(index) {
  if (index >= STATIONS.length) return;
  const station = STATIONS[index];

  document.getElementById('modal-station-icon').textContent = station.icon;
  document.getElementById('modal-station-name').textContent = station.name;
  document.getElementById('modal-story').textContent = station.story;
  document.getElementById('modal-question').textContent = station.question;
  document.getElementById('challenge-input').value = '';
  document.getElementById('challenge-feedback').className = 'challenge-feedback hidden';
  document.getElementById('challenge-feedback').textContent = '';

  const overlay = document.getElementById('station-modal');
  overlay.classList.remove('hidden');
  requestAnimationFrame(() => overlay.classList.add('visible'));
  setTimeout(() => document.getElementById('challenge-input').focus(), 300);

  // Update progress
  document.getElementById('progress-text').textContent = `Station ${index + 1} of 3`;
}

function closeModal() {
  const overlay = document.getElementById('station-modal');
  overlay.classList.remove('visible');
  setTimeout(() => overlay.classList.add('hidden'), 400);
}

/* ── ANSWER SUBMISSION ────────────────────── */
function submitAnswer() {
  const station = STATIONS[state.currentStation];
  const input = document.getElementById('challenge-input');
  const userAns = input.value.trim().toLowerCase();
  const feedback = document.getElementById('challenge-feedback');

  if (!userAns) {
    input.focus();
    input.style.borderColor = 'rgba(192,57,43,0.7)';
    setTimeout(() => { input.style.borderColor = ''; }, 1000);
    return;
  }

  const correct = checkAnswer(userAns, station.answer);

  if (correct) {
    // Success
    feedback.className = 'challenge-feedback success';
    feedback.textContent = station.successMsg;
    input.disabled = true;

    setTimeout(() => {
      closeModal();
      showSuccessFlash();

      state.completedStations.push(state.currentStation);
      state.currentStation++;
      saveState();

      setTimeout(() => {
        hideSuccessFlash();
        if (state.currentStation >= STATIONS.length) {
          // All done!
          setTimeout(() => showVictory(), 400);
        } else {
          moveBoatToStation(state.currentStation, false);
        }
        input.disabled = false;
      }, 1800);
    }, 900);

  } else {
    // Wrong
    feedback.className = 'challenge-feedback error';
    feedback.textContent = station.errorMsg;
    input.style.borderColor = 'rgba(192,57,43,0.7)';
    input.style.boxShadow = '0 0 12px rgba(192,57,43,0.25)';
    setTimeout(() => {
      input.style.borderColor = '';
      input.style.boxShadow = '';
      input.select();
    }, 1400);
  }
}

function checkAnswer(userAns, correctAns) {
  if (Array.isArray(correctAns)) {
    return correctAns.some(a => userAns === a.toLowerCase() || userAns.includes(a.toLowerCase()));
  }
  return userAns === correctAns.toLowerCase() || userAns.includes(correctAns.toLowerCase());
}

/* ── SUCCESS FLASH ────────────────────────── */
function showSuccessFlash() {
  const el = document.getElementById('success-flash');
  el.classList.remove('hidden');
  requestAnimationFrame(() => el.classList.add('showing'));
}
function hideSuccessFlash() {
  const el = document.getElementById('success-flash');
  el.classList.remove('showing');
  setTimeout(() => el.classList.add('hidden'), 300);
}

/* ── VICTORY SCREEN ───────────────────────── */
function showVictory() {
  animRunning = false;
  document.getElementById('victory-name').textContent = state.playerName;
  showScreen('screen-victory');
  spawnParticles();
}

function spawnParticles() {
  const container = document.getElementById('victory-particles');
  container.innerHTML = '';
  const colors = ['#d4a843', '#f0c060', '#ffffff', '#5dd88a', '#f5dea0', '#e8d5a8'];
  for (let i = 0; i < 50; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    p.style.left = Math.random() * 100 + 'vw';
    p.style.top = -20 + 'px';
    p.style.background = colors[Math.floor(Math.random() * colors.length)];
    const size = 4 + Math.random() * 8;
    p.style.width = size + 'px'; p.style.height = size + 'px';
    p.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
    const dur = 2.5 + Math.random() * 3;
    p.style.animation = `particleFall ${dur}s linear ${Math.random() * 2}s forwards`;
    container.appendChild(p);
  }
}

/* ── PARTICIPATION SCREEN ─────────────────── */
function showParticipation() {
  animRunning = false;
  document.getElementById('participation-name').textContent = state.playerName;
  showScreen('screen-participation');
}

/* ── CERTIFICATE GENERATION ───────────────── */
function downloadCertificate(isWinner) {
  const certCanvas = document.getElementById('cert-canvas');
  const W = 1200, H = 850;
  certCanvas.width = W; certCanvas.height = H;
  const c = certCanvas.getContext('2d');

  // Background
  const bgGrad = c.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#03111f');
  bgGrad.addColorStop(0.5, '#061e35');
  bgGrad.addColorStop(1, '#03111f');
  c.fillStyle = bgGrad;
  c.fillRect(0, 0, W, H);

  // Parchment overlay texture strips
  c.globalAlpha = 0.04;
  for (let i = 0; i < H; i += 3) {
    c.fillStyle = i % 6 === 0 ? '#d4a843' : '#ffffff';
    c.fillRect(0, i, W, 1);
  }
  c.globalAlpha = 1;

  // Outer decorative border
  drawCertBorder(c, W, H);

  // Inner golden frame
  c.strokeStyle = 'rgba(212,168,67,0.35)';
  c.lineWidth = 1;
  c.strokeRect(60, 60, W - 120, H - 120);

  // Compass rose top-center
  drawSmallCompass(c, W / 2, 120, 45);

  // Large title
  c.textAlign = 'center';
  c.fillStyle = '#d4a843';
  c.font = 'bold 15px Georgia, serif';
  c.letterSpacing = '0.3em';
  c.fillText('THE PIRATE HARBOR TREASURE HUNT', W / 2, 190);

  // Certificate type
  const certType = isWinner ? 'CERTIFICATE OF MASTERY' : 'CERTIFICATE OF PARTICIPATION';
  c.fillStyle = '#f0c060';
  c.font = 'bold 36px Georgia, serif';
  c.fillText(certType, W / 2, 255);

  // Divider line
  drawGoldenLine(c, W / 2 - 200, W / 2 + 200, 280, 2);

  // "This certifies that"
  c.fillStyle = 'rgba(242,232,208,0.7)';
  c.font = 'italic 20px Georgia, serif';
  c.fillText('This certifies that', W / 2, 330);

  // Player name
  c.fillStyle = '#f5dea0';
  c.font = 'bold 52px Georgia, serif';
  c.fillText(state.playerName, W / 2, 405);

  // Name underline
  const nameW = c.measureText(state.playerName).width;
  drawGoldenLine(c, W / 2 - nameW / 2 - 20, W / 2 + nameW / 2 + 20, 420, 1);

  // Description
  c.fillStyle = 'rgba(242,232,208,0.85)';
  c.font = 'italic 20px Georgia, serif';
  if (isWinner) {
    c.fillText('has successfully completed all three challenges of the Harbor', W / 2, 470);
    c.fillText('and earned the honored title of', W / 2, 500);
  } else {
    c.fillText('has participated in the legendary voyage across the Harbor', W / 2, 470);
    c.fillText('showing courage and determination throughout', W / 2, 500);
  }

  // Big title
  c.fillStyle = '#d4a843';
  c.font = 'bold 30px Georgia, serif';
  if (isWinner) {
    c.fillText('"Successful Pirate of the Kotka Harbor"', W / 2, 560);
  } else {
    c.fillText('"Brave Sailor of the Kotka Harbor"', W / 2, 560);
  }

  // Second divider
  drawGoldenLine(c, W / 2 - 300, W / 2 + 300, 590, 1);

  // Bottom info row
  const dateStr = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  c.fillStyle = 'rgba(212,168,67,0.7)';
  c.font = '15px Georgia, serif';
  c.textAlign = 'left';
  c.fillText(`Date: ${dateStr}`, 120, 650);
  c.textAlign = 'right';
  c.fillText('Kotka Harbor Authority', W - 120, 650);

  // Decorative anchors
  c.font = '50px serif';
  c.textAlign = 'center';
  c.globalAlpha = 0.25;
  c.fillStyle = '#d4a843';
  c.fillText('⚓', 150, 700);
  c.fillText('⚓', W - 150, 700);
  c.globalAlpha = 1;

  // Footer emblem
  c.fillStyle = '#d4a843';
  c.font = '22px serif';
  c.textAlign = 'center';
  c.fillText('⚓ ✦ ⚓', W / 2, 730);

  c.fillStyle = 'rgba(212,168,67,0.5)';
  c.font = '13px Georgia, serif';
  c.fillText('www.kotka-harbor-treasurehunt.fi', W / 2, 760);

  // Export
  const link = document.createElement('a');
  link.download = isWinner ? `Winner_Certificate_${state.playerName}.png` : `Participation_Certificate_${state.playerName}.png`;
  link.href = certCanvas.toDataURL('image/png');
  link.click();
}

function drawCertBorder(c, W, H) {
  // Outer gold border with corner ornaments
  c.strokeStyle = '#d4a843';
  c.lineWidth = 3;
  c.strokeRect(30, 30, W - 60, H - 60);

  // Corner ornaments
  const corners = [[30, 30], [W - 30, 30], [30, H - 30], [W - 30, H - 30]];
  corners.forEach(([cx, cy]) => {
    c.beginPath();
    c.arc(cx, cy, 10, 0, Math.PI * 2);
    c.fillStyle = '#d4a843';
    c.fill();
  });

  // Decorative side dots
  c.fillStyle = 'rgba(212,168,67,0.4)';
  for (let x = 60; x < W - 60; x += 30) {
    c.beginPath(); c.arc(x, 30, 2, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(x, H - 30, 2, 0, Math.PI * 2); c.fill();
  }
  for (let y = 60; y < H - 60; y += 30) {
    c.beginPath(); c.arc(30, y, 2, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(W - 30, y, 2, 0, Math.PI * 2); c.fill();
  }
}

function drawGoldenLine(c, x1, x2, y, lw) {
  const grad = c.createLinearGradient(x1, y, x2, y);
  grad.addColorStop(0, 'transparent');
  grad.addColorStop(0.3, 'rgba(212,168,67,0.7)');
  grad.addColorStop(0.7, 'rgba(212,168,67,0.7)');
  grad.addColorStop(1, 'transparent');
  c.beginPath();
  c.moveTo(x1, y); c.lineTo(x2, y);
  c.strokeStyle = grad;
  c.lineWidth = lw;
  c.stroke();
}

function drawSmallCompass(c, cx, cy, r) {
  c.save();
  c.globalAlpha = 0.6;
  c.beginPath();
  c.arc(cx, cy, r, 0, Math.PI * 2);
  c.strokeStyle = '#d4a843';
  c.lineWidth = 1.5; c.stroke();
  c.beginPath();
  c.arc(cx, cy, r * 0.6, 0, Math.PI * 2);
  c.lineWidth = 0.8; c.stroke();
  // N
  c.fillStyle = '#d4a843';
  c.font = `bold ${r * 0.35}px Cinzel, serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('N', cx, cy - r * 0.75);
  // Lines
  const dirs = [0, 90, 180, 270];
  dirs.forEach(deg => {
    const rad = (deg - 90) * Math.PI / 180;
    c.beginPath();
    c.moveTo(cx + Math.cos(rad) * r * 0.2, cy + Math.sin(rad) * r * 0.2);
    c.lineTo(cx + Math.cos(rad) * r * 0.95, cy + Math.sin(rad) * r * 0.95);
    c.strokeStyle = '#d4a843'; c.lineWidth = 1; c.stroke();
  });
  c.restore();
}

/* ── RESTART ──────────────────────────────── */
function restartGame() {
  sessionStorage.removeItem('pirateState');
  state.playerName = '';
  state.currentStation = 0;
  state.completedStations = [];
  state.failed = false;
  animRunning = false;
  showScreen('screen-entry');
  document.getElementById('player-name').value = '';
  setTimeout(() => document.getElementById('player-name').focus(), 500);
}

/* ── SESSION PERSISTENCE ──────────────────── */
function saveState() {
  sessionStorage.setItem('pirateState', JSON.stringify({
    playerName: state.playerName,
    currentStation: state.currentStation,
    completedStations: state.completedStations,
    failed: state.failed,
  }));
}

/* ── GLOBAL ENTER KEY ─────────────────────── */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    // Do nothing — user must complete the challenge
  }
});
