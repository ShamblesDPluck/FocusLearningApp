'use strict';

const DEFAULT_PROFILES = [
  {
    id: 'standard',
    name: 'Standard – Soziale Medien',
    blocklist: ['youtube.com', 'instagram.com', 'tiktok.com', 'reddit.com', 'twitch.tv', 'x.com', 'facebook.com'],
    allowlist: [],
    exceptions: [],
  },
  {
    id: 'strict',
    name: 'Streng – Alle Ablenkungen',
    blocklist: [
      'youtube.com', 'instagram.com', 'tiktok.com', 'reddit.com', 'twitch.tv', 'x.com', 'facebook.com',
      'netflix.com', 'disneyplus.com', 'primevideo.com', 'pinterest.com', 'snapchat.com', 'linkedin.com/feed',
    ],
    allowlist: ['youtube.com/feed/subscriptions'],
    exceptions: ['wikipedia.org'],
  },
];

const els = {};
let model = null;
let saveMessageTimer = null;

function $(id) {
  if (!els[id]) els[id] = document.getElementById(id);
  return els[id];
}

function linesToArray(text) {
  return Array.from(new Set(String(text || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean)));
}

function arrayToLines(list) {
  return (Array.isArray(list) ? list : []).join('\n');
}

function cleanApiUrl(value) {
  return String(value || 'http://localhost:3000').trim().replace(/\/+$/, '') || 'http://localhost:3000';
}

function currentProfile() {
  return model.profiles.find((p) => p.id === model.activeProfileId) || model.profiles[0];
}

function normalizeStored(raw) {
  const profiles = Array.isArray(raw.profiles) && raw.profiles.length > 0
    ? raw.profiles.map((p, index) => ({
        id: String(p.id || `profil-${index + 1}`),
        name: String(p.name || `Profil ${index + 1}`),
        blocklist: Array.isArray(p.blocklist) ? p.blocklist : [],
        allowlist: Array.isArray(p.allowlist) ? p.allowlist : [],
        exceptions: Array.isArray(p.exceptions) ? p.exceptions : [],
      }))
    : DEFAULT_PROFILES.map((p) => ({ ...p, blocklist: [...p.blocklist], allowlist: [...p.allowlist], exceptions: [...p.exceptions] }));
  return {
    apiUrl: cleanApiUrl(raw.apiUrl),
    token: String(raw.token || ''),
    enabled: raw.enabled !== false,
    activeProfileId: profiles.some((p) => p.id === raw.activeProfileId) ? raw.activeProfileId : profiles[0].id,
    profiles,
    temporaryBlocks: Array.isArray(raw.temporaryBlocks)
      ? raw.temporaryBlocks.filter((b) => b && b.pattern && Number.isFinite(Date.parse(b.until)))
      : [],
  };
}

function setMessage(text, kind) {
  const el = $('saveMessage');
  el.textContent = text;
  el.className = `save-message${kind ? ` ${kind}` : ''}`;
  if (saveMessageTimer) clearTimeout(saveMessageTimer);
  if (text) saveMessageTimer = setTimeout(() => { el.textContent = ''; el.className = 'save-message'; }, 7000);
}

function collectFields() {
  const profile = currentProfile();
  if (!profile) return;
  profile.name = $('profileName').value.trim() || 'Unbenanntes Profil';
  profile.blocklist = linesToArray($('blocklist').value);
  profile.allowlist = linesToArray($('allowlist').value);
  profile.exceptions = linesToArray($('exceptions').value);
  model.apiUrl = cleanApiUrl($('apiUrl').value);
  model.token = $('token').value.trim();
  model.enabled = $('enabled').checked;
}

function renderProfileTabs() {
  const host = $('profileTabs');
  host.innerHTML = '';
  const select = $('activeProfile');
  select.innerHTML = '';
  for (const profile of model.profiles) {
    const option = document.createElement('option');
    option.value = profile.id;
    option.textContent = profile.name;
    if (profile.id === model.activeProfileId) option.selected = true;
    select.appendChild(option);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `profile-tab${profile.id === model.activeProfileId ? ' active' : ''}`;
    btn.textContent = profile.name;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', profile.id === model.activeProfileId ? 'true' : 'false');
    btn.addEventListener('click', () => switchProfile(profile.id));
    host.appendChild(btn);
  }
  select.value = model.activeProfileId;
}

function renderProfileEditor() {
  const profile = currentProfile();
  if (!profile) return;
  $('profileName').value = profile.name;
  $('blocklist').value = arrayToLines(profile.blocklist);
  $('allowlist').value = arrayToLines(profile.allowlist);
  $('exceptions').value = arrayToLines(profile.exceptions);
  $('deleteProfile').disabled = model.profiles.length <= 1;
}

function renderConnection() {
  $('apiUrl').value = model.apiUrl;
  $('token').value = model.token;
  $('enabled').checked = model.enabled;
}

function renderTemps() {
  const host = $('tempList');
  host.innerHTML = '';
  if (model.temporaryBlocks.length === 0) {
    const p = document.createElement('p');
    p.className = 'muted-inline';
    p.textContent = 'Keine zeitlich begrenzten Sperren aktiv.';
    host.appendChild(p);
    return;
  }
  for (const block of model.temporaryBlocks) {
    const until = Date.parse(block.until);
    const expired = until <= Date.now();
    const item = document.createElement('div');
    item.className = 'temp-item';
    const text = document.createElement('div');
    const strong = document.createElement('strong');
    strong.className = 'mono';
    strong.textContent = block.pattern;
    const span = document.createElement('span');
    span.textContent = ` · bis ${new Date(until).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}${expired ? ' (abgelaufen)' : ''}`;
    text.append(strong, span);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'ghost';
    remove.textContent = 'Entfernen';
    remove.addEventListener('click', () => {
      model.temporaryBlocks = model.temporaryBlocks.filter((b) => b !== block);
      renderTemps();
    });
    item.append(text, remove);
    host.appendChild(item);
  }
}

function renderAll() {
  renderConnection();
  renderProfileTabs();
  renderProfileEditor();
  renderTemps();
}

function switchProfile(id) {
  if (id === model.activeProfileId) return;
  collectFields();
  model.activeProfileId = id;
  renderProfileTabs();
  renderProfileEditor();
}

async function saveConfig(showMessage = true) {
  collectFields();
  const config = {
    apiUrl: cleanApiUrl(model.apiUrl),
    token: model.token,
    enabled: model.enabled,
    activeProfileId: model.activeProfileId,
    profiles: model.profiles,
    temporaryBlocks: model.temporaryBlocks,
  };
  model.apiUrl = config.apiUrl;
  await chrome.storage.local.set(config);
  if (showMessage) setMessage('Gespeichert. Synchronisiere mit FocusFlow …', '');
  return config;
}

function statusRow(label, value) {
  return `<div class="row"><span class="label">${label}</span><span class="value">${value}</span></div>`;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function renderStatus(response, saved) {
  const box = $('statusBox');
  const pill = $('connectionPill');
  const error = response && response.error ? response.error : saved && saved.lastSyncError;
  const state = response ? response.state : saved && saved.lastTimerState;
  const temporaryActive = response ? response.temporaryActive : saved && saved.temporaryActive;
  if (error) {
    pill.textContent = 'Verbindung prüfen';
    pill.className = 'pill danger';
  } else if (response && response.focusActive) {
    pill.textContent = 'Fokus aktiv';
    pill.className = 'pill success';
  } else if (temporaryActive) {
    pill.textContent = 'Zeitliche Sperre aktiv';
    pill.className = 'pill warning';
  } else {
    pill.textContent = 'Bereit';
    pill.className = 'pill';
  }

  let html = '';
  if (error) {
    html += `<div class="notice" style="border-color: rgba(248,113,113,.3); color: #fca5a5"><strong>Hinweis:</strong> ${escapeHtml(error)}</div>`;
  }
  if (state && state.active) {
    html += `<div class="status-timer">${escapeHtml(formatClock(state.phaseEndsAt ? (Date.parse(state.phaseEndsAt) - Date.now()) / 1000 : state.focusSeconds))}</div>`;
    html += statusRow('Phase', state.phase === 'focus' ? (state.paused ? 'Fokus (pausiert)' : 'Fokus') : 'Pause');
    html += statusRow('Ziel / Aufgabe', escapeHtml(state.goal || '–'));
    html += statusRow('Studienfach', escapeHtml(state.moduleName || '–'));
    html += statusRow('Blockierung', state.phase === 'focus' ? 'Aktiv' : 'Nicht aktiv (Pause)');
  } else {
    html += '<p class="muted-inline">Keine aktive Fokussitzung. Starte eine Sitzung in FocusFlow, um Ablenkungen zu blockieren.</p>';
    if (temporaryActive) html += '<p class="muted-inline">Eine zeitlich begrenzte Sperre ist aktiv.</p>';
  }
  if (saved && saved.lastSyncAt) {
    html += statusRow('Letzte Synchronisierung', escapeHtml(new Date(saved.lastSyncAt).toLocaleTimeString('de-DE')));
  }
  box.innerHTML = html;
}

async function syncNow(showMessage = true) {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'resync' });
    const saved = await chrome.storage.local.get(['lastSyncAt', 'lastSyncError', 'lastTimerState', 'temporaryActive']);
    renderStatus(response, saved);
    if (showMessage) {
      if (response && response.error) setMessage(response.error, 'error');
      else setMessage(response && response.focusActive ? 'Synchronisiert – Fokus-Schutz ist aktiv.' : 'Synchronisiert.', 'success');
    }
    return response;
  } catch (error) {
    setMessage(error instanceof Error ? error.message : 'Synchronisierung fehlgeschlagen.', 'error');
    return null;
  }
}

async function fetchStats() {
  const box = $('statsBox');
  const apiUrl = cleanApiUrl($('apiUrl').value || model.apiUrl);
  const token = $('token').value.trim() || model.token;
  if (!token) {
    box.innerHTML = '<p class="muted-inline">Speichere zuerst einen Erweiterungs-Token.</p>';
    return;
  }
  try {
    const response = await fetch(`${apiUrl}/api/extension/stats`, {
      headers: { 'x-extension-token': token },
      cache: 'no-store',
    });
    if (!response.ok) throw new Error(`Server antwortet mit ${response.status}.`);
    const stats = await response.json();
    const top = (stats.byDomain || []).slice(0, 6).map((row) =>
      `<div class="domain-row"><span class="mono">${escapeHtml(row.domain)}</span><span>${Number(row.count) || 0}×</span></div>`,
    ).join('');
    box.innerHTML = `
      <div class="stat-grid">
        <div class="stat-tile"><strong>${Number(stats.today) || 0}</strong><span>heute blockiert</span></div>
        <div class="stat-tile"><strong>${Number(stats.total) || 0}</strong><span>insgesamt blockiert</span></div>
      </div>
      ${top ? `<div class="domain-list">${top}</div>` : '<p class="muted-inline">Noch keine blockierten Aufrufe.</p>'}
    `;
  } catch (error) {
    box.innerHTML = `<div class="notice" style="border-color: rgba(248,113,113,.3); color: #fca5a5">${escapeHtml(error instanceof Error ? error.message : 'Statistik konnte nicht geladen werden.')}</div>`;
  }
}

async function refreshSavedStatus() {
  const saved = await chrome.storage.local.get(['lastSyncAt', 'lastSyncError', 'lastTimerState', 'temporaryActive', 'apiUrl']);
  renderStatus(null, saved);
}

async function init() {
  const raw = await chrome.storage.local.get(null);
  model = normalizeStored(raw);
  renderAll();
  await refreshSavedStatus();
  if (model.token) void fetchStats();

  $('activeProfile').addEventListener('change', (event) => switchProfile(event.target.value));

  $('addProfile').addEventListener('click', () => {
    collectFields();
    const id = `profil-${Date.now().toString(36)}`;
    model.profiles.push({
      id,
      name: `Neues Profil ${model.profiles.length + 1}`,
      blocklist: [],
      allowlist: [],
      exceptions: [],
    });
    model.activeProfileId = id;
    renderProfileTabs();
    renderProfileEditor();
    $('profileName').focus();
    $('profileName').select();
  });

  $('deleteProfile').addEventListener('click', () => {
    if (model.profiles.length <= 1) return;
    const profile = currentProfile();
    if (!window.confirm(`Profil „${profile.name}“ wirklich löschen?`)) return;
    model.profiles = model.profiles.filter((p) => p.id !== profile.id);
    model.activeProfileId = model.profiles[0].id;
    renderProfileTabs();
    renderProfileEditor();
  });

  $('addTemp').addEventListener('click', () => {
    const pattern = $('tempPattern').value.trim().toLowerCase();
    const minutes = Math.max(1, Math.min(480, Number($('tempMinutes').value) || 0));
    if (!pattern) {
      setMessage('Bitte eine Domain für die zeitlich begrenzte Sperre eingeben.', 'error');
      return;
    }
    model.temporaryBlocks.push({ pattern, until: new Date(Date.now() + minutes * 60000).toISOString() });
    $('tempPattern').value = '';
    $('tempMinutes').value = '30';
    renderTemps();
    setMessage('Zeitlich begrenzte Sperre vorgemerkt. Bitte speichern.', '');
  });

  $('fetchToken').addEventListener('click', async () => {
    const apiUrl = cleanApiUrl($('apiUrl').value);
    try {
      const response = await fetch(`${apiUrl}/api/extension/token`, { cache: 'no-store' });
      if (!response.ok) throw new Error(`Server antwortet mit ${response.status}.`);
      const data = await response.json();
      if (!data.token) throw new Error('Der Server hat keinen Token geliefert.');
      $('apiUrl').value = apiUrl;
      $('token').value = data.token;
      setMessage('Token vom lokalen FocusFlow-Server übernommen. Bitte speichern.', 'success');
    } catch (error) {
      setMessage(`Token konnte nicht abgerufen werden. Läuft FocusFlow auf ${apiUrl}? ${error instanceof Error ? error.message : ''}`, 'error');
    }
  });

  $('saveButton').addEventListener('click', async () => {
    try {
      await saveConfig(false);
      const response = await syncNow(false);
      const saved = await chrome.storage.local.get(['lastSyncAt', 'lastSyncError', 'lastTimerState', 'temporaryActive']);
      renderStatus(response, saved);
      if (response && response.error) setMessage(response.error, 'error');
      else setMessage('Gespeichert und synchronisiert.', 'success');
      void fetchStats();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Speichern fehlgeschlagen.', 'error');
    }
  });

  $('syncButton').addEventListener('click', async () => {
    await saveConfig(false);
    await syncNow(true);
    void fetchStats();
  });

  $('refreshStatus').addEventListener('click', () => void syncNow(true));
  $('refreshStats').addEventListener('click', () => void fetchStats());

  // Statusanzeige regelmäßig aktualisieren, solange die Seite offen ist.
  setInterval(() => { void refreshSavedStatus(); }, 15000);
}

void init();
