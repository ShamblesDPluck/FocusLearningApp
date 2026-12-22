'use strict';

let state = null;
let targetEnd = 0;
let tickTimer = null;

const statusLabel = document.getElementById('statusLabel');
const timerValue = document.getElementById('timerValue');
const timerDetail = document.getElementById('timerDetail');
const progressBar = document.getElementById('progressBar');
const statusDot = document.getElementById('statusDot');
const syncError = document.getElementById('syncError');

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function setBadge(activeFocus, hasError) {
  statusDot.className = 'status-dot';
  if (hasError) statusDot.classList.add('error');
  else if (activeFocus) statusDot.classList.add('active');
  else statusDot.classList.add('idle');
}

function render() {
  if (!state) return;
  const timer = state.state;
  const error = state.error;
  syncError.hidden = !error;
  syncError.textContent = error || '';
  setBadge(Boolean(state.focusActive), Boolean(error));

  if (!timer || !timer.active) {
    statusLabel.textContent = state.temporaryActive ? 'Zeitlich begrenzte Sperre aktiv' : 'Keine aktive Fokussitzung';
    timerValue.textContent = '--:--';
    timerDetail.textContent = state.temporaryActive
      ? 'Webseiten bleiben bis zum Ende der Sperre blockiert.'
      : 'Starte eine Fokussitzung in FocusFlow, um Ablenkungen zu blockieren.';
    progressBar.style.width = '0%';
    return;
  }

  if (timer.phase !== 'focus') {
    statusLabel.textContent = timer.phase === 'short_break' || timer.phase === 'long_break' || timer.phase === 'break' ? 'Pause' : 'Fokussitzung';
    timerValue.textContent = formatClock(timer.remainingSeconds || 0);
    timerDetail.textContent = 'In der Pause sind Webseiten nicht blockiert.';
    progressBar.style.width = '100%';
    return;
  }

  statusLabel.textContent = timer.paused ? 'Fokus pausiert · Schutz aktiv' : 'Fokussitzung läuft · Schutz aktiv';
  timerDetail.textContent = `${timer.moduleName || 'Lernen'}${timer.goal ? ` · ${timer.goal}` : ''}`;
  if (timer.remainingSeconds !== null && timer.remainingSeconds !== undefined) {
    targetEnd = Date.now() + timer.remainingSeconds * 1000;
    timerValue.textContent = formatClock(timer.remainingSeconds);
    progressBar.style.width = timer.plannedSeconds ? `${Math.min(100, Math.round((timer.focusSeconds / timer.plannedSeconds) * 100))}%` : '100%';
  } else if (timer.phaseEndsAt) {
    targetEnd = Date.parse(timer.phaseEndsAt);
    timerValue.textContent = formatClock((targetEnd - Date.now()) / 1000);
    progressBar.style.width = '100%';
  } else {
    targetEnd = 0;
    timerValue.textContent = timer.paused ? 'Pause' : formatClock(timer.focusSeconds || 0);
    progressBar.style.width = '100%';
  }
}

function tick() {
  if (!state || !state.state || !state.state.active || !targetEnd) return;
  const remaining = Math.max(0, (targetEnd - Date.now()) / 1000);
  timerValue.textContent = formatClock(remaining);
  if (remaining <= 0) {
    clearInterval(tickTimer);
    setTimeout(() => void resync(), 1600);
  }
}

async function resync() {
  syncError.hidden = true;
  statusLabel.textContent = 'Synchronisiere …';
  try {
    const response = await chrome.runtime.sendMessage({ type: 'resync' });
    state = response;
    render();
  } catch (error) {
    syncError.hidden = false;
    syncError.textContent = error instanceof Error ? error.message : 'Synchronisierung fehlgeschlagen.';
    setBadge(false, true);
  }
}

document.getElementById('syncButton').addEventListener('click', () => void resync());
document.getElementById('focusButton').addEventListener('click', () => void chrome.runtime.sendMessage({ type: 'openFocus' }));
document.getElementById('optionsButton').addEventListener('click', () => void chrome.runtime.sendMessage({ type: 'openOptions' }));

void resync();
tickTimer = setInterval(tick, 1000);
