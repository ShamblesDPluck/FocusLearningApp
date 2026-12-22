'use strict';

let state = null;
let targetEnd = 0;
let tickTimer = null;
let currentSite = '';
let currentUrl = '';
let ended = false;

const els = {
  siteLine: document.getElementById('siteLine'),
  leadText: document.getElementById('leadText'),
  phaseLabel: document.getElementById('phaseLabel'),
  phaseDetail: document.getElementById('phaseDetail'),
  timeValue: document.getElementById('timeValue'),
  goalLine: document.getElementById('goalLine'),
  blockProgress: document.getElementById('blockProgress'),
  stateNote: document.getElementById('stateNote'),
  focusButton: document.getElementById('focusButton'),
  endButton: document.getElementById('endButton'),
  endConfirm: document.getElementById('endConfirm'),
  confirmEndButton: document.getElementById('confirmEndButton'),
  cancelEndButton: document.getElementById('cancelEndButton'),
  endedBox: document.getElementById('endedBox'),
  returnButton: document.getElementById('returnButton'),
};

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function siteFromUrl(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function setPhase(label, detail, kind) {
  els.phaseLabel.textContent = label;
  els.phaseLabel.className = `phase-pill${kind ? ` ${kind}` : ''}`;
  els.phaseDetail.textContent = detail || '';
}

function showNote(text) {
  els.stateNote.hidden = !text;
  els.stateNote.textContent = text || '';
}

function render() {
  if (!state) return;
  const timer = state.state;
  const error = state.error;

  if (currentSite) {
    els.siteLine.hidden = false;
    els.siteLine.textContent = `Blockiert: ${currentSite}`;
  }

  if (error) {
    showNote(`${error} Die Blockierung bleibt bestehen, solange die Erweiterung keine Freigabe erhält.`);
  } else {
    showNote('');
  }

  if (!timer || !timer.active) {
    setPhase(state.temporaryActive ? 'Zeitlich begrenzte Sperre' : 'Keine aktive Fokussitzung', '', 'idle');
    els.timeValue.textContent = '--:--';
    els.goalLine.textContent = '';
    els.blockProgress.style.width = '0%';
    els.endButton.hidden = true;
    if (!state.temporaryActive) {
      els.leadText.textContent = 'Es läuft gerade keine Fokussitzung. Diese Seite bleibt nur blockiert, solange eine zeitlich begrenzte Sperre aktiv ist.';
    } else {
      els.leadText.textContent = 'Eine zeitlich begrenzte Sperre ist aktiv. Sie wird automatisch aufgehoben, sobald die gewählte Zeit abgelaufen ist.';
    }
    return;
  }

  els.endButton.hidden = false;

  if (timer.phase !== 'focus') {
    setPhase('Pause', 'Keine Blockierung während der Pause', 'break');
    els.timeValue.textContent = formatClock(timer.remainingSeconds || 0);
    els.goalLine.textContent = timer.goal || '';
    els.blockProgress.style.width = '100%';
    els.leadText.textContent = 'Du bist gerade in einer Pause. Diese Seite wird gleich wieder freigegeben – oder du kehrst zum Fokus-Timer zurück.';
    return;
  }

  setPhase(timer.paused ? 'Fokus pausiert' : 'Fokussitzung läuft', timer.paused ? 'Der Schutz bleibt aktiv' : 'Ablenkungen sind blockiert', '');
  els.goalLine.textContent = [timer.moduleName, timer.goal].filter(Boolean).join(' · ') || 'Lernen';
  els.leadText.textContent = 'Du hast dich für eine ungestörte Lerneinheit entschieden. Kehre zu deinem Lernziel zurück – diese Seite läuft dir nicht weg.';

  if (timer.remainingSeconds !== null && timer.remainingSeconds !== undefined && timer.phaseEndsAt) {
    const offset = timer.serverNow ? Date.parse(timer.serverNow) - Date.now() : 0;
    targetEnd = Date.parse(timer.phaseEndsAt) - offset;
  } else if (timer.remainingSeconds !== null && timer.remainingSeconds !== undefined) {
    targetEnd = Date.now() + timer.remainingSeconds * 1000;
  } else {
    targetEnd = 0;
  }

  if (targetEnd) {
    els.timeValue.textContent = formatClock((targetEnd - Date.now()) / 1000);
  } else {
    els.timeValue.textContent = timer.paused ? 'Pause' : formatClock(timer.focusSeconds || 0);
  }
  const planned = Number(timer.plannedSeconds) || 0;
  const focus = Number(timer.focusSeconds) || 0;
  els.blockProgress.style.width = planned > 0 ? `${Math.min(100, Math.round((focus / planned) * 100))}%` : '100%';
}

function tick() {
  if (!state || !state.state || !state.state.active || ended) return;
  const timer = state.state;
  if (timer.phase !== 'focus') return;
  if (!targetEnd) return;
  const remaining = (targetEnd - Date.now()) / 1000;
  els.timeValue.textContent = formatClock(Math.max(0, remaining));
  if (remaining <= 0) {
    setPhase('Fokuszeit beendet', 'Blockierung wird aufgehoben …', 'idle');
    clearInterval(tickTimer);
    tickTimer = null;
    setTimeout(() => void refresh(true), 1800);
  }
}

async function refresh(report = false) {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'getState' });
    state = response;
    if (response && response.blockedUrl && !currentUrl) {
      currentUrl = response.blockedUrl;
      currentSite = currentSite || siteFromUrl(currentUrl);
    }
    if (report && currentSite) {
      void chrome.runtime.sendMessage({ type: 'reportBlocked', domain: currentSite, url: currentUrl || '' });
    }
    render();
    if (!tickTimer) tickTimer = setInterval(tick, 1000);
  } catch (error) {
    showNote('Die Erweiterung konnte den Fokusstatus nicht abfragen. Bitte lade die Seite neu.');
    setPhase('Status unbekannt', '', 'idle');
    console.warn('[FocusFlow] Statusabfrage fehlgeschlagen:', error);
  }
}

els.focusButton.addEventListener('click', () => {
  void chrome.runtime.sendMessage({ type: 'openFocus' });
});

els.endButton.addEventListener('click', () => {
  els.endConfirm.hidden = false;
  els.endButton.hidden = true;
});

els.cancelEndButton.addEventListener('click', () => {
  els.endConfirm.hidden = true;
  els.endButton.hidden = false;
});

els.confirmEndButton.addEventListener('click', async () => {
  els.confirmEndButton.disabled = true;
  els.confirmEndButton.textContent = 'Wird beendet …';
  try {
    const response = await chrome.runtime.sendMessage({ type: 'endSession' });
    if (!response || !response.ok) throw new Error((response && response.error) || 'Sitzung konnte nicht beendet werden.');
    ended = true;
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
    els.endConfirm.hidden = true;
    els.endButton.hidden = true;
    els.endedBox.hidden = false;
    setPhase('Fokus beendet', 'Blockierung aufgehoben', 'idle');
    els.timeValue.textContent = '00:00';
    els.blockProgress.style.width = '0%';
    showNote('');
  } catch (error) {
    els.confirmEndButton.disabled = false;
    els.confirmEndButton.textContent = 'Ja, Sitzung beenden';
    showNote(error instanceof Error ? error.message : 'Sitzung konnte nicht beendet werden. Läuft der lokale Server?');
  }
});

els.returnButton.addEventListener('click', async () => {
  const response = await chrome.runtime.sendMessage({ type: 'returnToPage', url: currentUrl });
  if (!response || !response.ok) {
    showNote('Die ursprüngliche Adresse ist unbekannt. Du kannst sie jetzt neu aufrufen.');
  }
});

window.addEventListener('beforeunload', () => {
  if (tickTimer) clearInterval(tickTimer);
});

(function init() {
  const params = new URLSearchParams(window.location.search);
  currentSite = params.get('site') || '';
  if (!currentSite) {
    const ref = document.referrer;
    if (ref && /^https?:\/\//i.test(ref)) {
      currentUrl = ref;
      currentSite = siteFromUrl(ref);
    }
  }
  void refresh(true);
})();
