import { state, saveState } from "./state.js";
import { show, showToast } from "./utils.js";

let restTimerSeconds = state.settings.lastRestSeconds || 60;
let restTimerRemaining = restTimerSeconds;
let restTimerInterval = null;

function formatTimer(secs) {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function updateTimerDisplay() {
  document.getElementById("timerDisplay").textContent = formatTimer(restTimerRemaining);
}

function highlightTimerPreset() {
  document.querySelectorAll(".timer-preset-btn").forEach((btn) => {
    btn.classList.toggle("active", parseInt(btn.dataset.secs) === restTimerSeconds);
  });
}

function playBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch (e) {
    // audio not available; ignore
  }
}

function onTimerFinish() {
  stopTimerInterval();
  playBeep();
  showToast("⏱️ Rest timer done");
  restTimerRemaining = restTimerSeconds;
  updateTimerDisplay();
}

export function setTimerPreset(secs) {
  restTimerSeconds = secs;
  restTimerRemaining = secs;
  state.settings.lastRestSeconds = secs;
  saveState();
  highlightTimerPreset();
  updateTimerDisplay();
}

export function openTimer() {
  restTimerRemaining = restTimerSeconds;
  highlightTimerPreset();
  updateTimerDisplay();
  show("timerOverlay", true);
}

export function startTimer() {
  stopTimerInterval();
  restTimerInterval = setInterval(() => {
    restTimerRemaining--;
    updateTimerDisplay();
    if (restTimerRemaining <= 0) onTimerFinish();
  }, 1000);
}

export function resetTimer() {
  stopTimerInterval();
  restTimerRemaining = restTimerSeconds;
  updateTimerDisplay();
}

export function stopTimerInterval() {
  if (restTimerInterval) {
    clearInterval(restTimerInterval);
    restTimerInterval = null;
  }
}
