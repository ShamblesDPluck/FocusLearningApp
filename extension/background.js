/* FocusFlow Browser-Erweiterung – Service Worker (Manifest V3) */
'use strict';

const RULE_START = 10000;
const RULE_END = 12000;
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

const CONFIG_DEFAULTS = {
  apiUrl: 'http://localhost:3000',
  token: '',
  enabled: true,
  activeProfileId: 'standard',
  profiles: DEFAULT_PROFILES,
  temporaryBlocks: [],
};

function cleanApiUrl(value) {
  return String(value || 'http://localhost:3000').trim().replace(/\/+$/, '') || 'http://localhost:3000';
}

function normalizePattern(pattern) {
  return String(pattern || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/+$/, '');
}

async function getConfig() {
  const raw = await chrome.storage.local.get(null);
  const profiles = Array.isArray(raw.profiles) && raw.profiles.length > 0
    ? raw.profiles.map((p) => ({
        id: String(p.id || 'profil'),
        name: String(p.name || 'Profil'),
        blocklist: Array.isArray(p.blocklist) ? p.blocklist : [],
        allowlist: Array.isArray(p.allowlist) ? p.allowlist : [],
        exceptions: Array.isArray(p.exceptions) ? p.exceptions : [],
      }))
    : DEFAULT_PROFILES;
  return {
    apiUrl: cleanApiUrl(raw.apiUrl),
    token: String(raw.token || ''),
    enabled: raw.enabled !== false,
    activeProfileId: profiles.some((p) => p.id === raw.activeProfileId) ? raw.activeProfileId : profiles[0].id,
    profiles,
    temporaryBlocks: Array.isArray(raw.temporaryBlocks) ? raw.temporaryBlocks : [],
  };
}

function activeProfile(config) {
  return config.profiles.find((p) => p.id === config.activeProfileId) || config.profiles[0] || DEFAULT_PROFILES[0];
}

function urlHost(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

function patternMatchesUrl(pattern, url) {
  const p = normalizePattern(pattern);
  if (!p) return false;
  let normalizedUrl = String(url || '').toLowerCase();
  try {
    const parsed = new URL(normalizedUrl);
    normalizedUrl = `${parsed.hostname.replace(/^www\./, '')}${parsed.pathname}${parsed.search}`.toLowerCase();
  } catch {
    normalizedUrl = normalizedUrl.replace(/^https?:\/\//, '').replace(/^www\./, '');
  }
  if (!p.includes('/')) {
    const host = urlHost(url);
    return host === p || host.endsWith(`.${p}`);
  }
  return normalizedUrl.includes(p);
}

function ruleFilter(pattern) {
  const p = normalizePattern(pattern);
  if (!p) return '';
  if (p.includes('*')) return `||${p}`;
  return p.includes('/') ? `||${p}*` : `||${p}^`;
}

async function fetchTimer(config) {
  if (!config.token) return { state: null, error: 'Noch kein Erweiterungs-Token gespeichert.' };
  try {
    const response = await fetch(`${cleanApiUrl(config.apiUrl)}/api/extension/timer`, {
      headers: { 'x-extension-token': config.token },
      cache: 'no-store',
    });
    if (!response.ok) {
      let message = `Server antwortet mit ${response.status}.`;
      try {
        const data = await response.json();
        if (data && data.error) message = data.error;
      } catch {
        // Antwort war kein JSON.
      }
      return { state: null, error: message };
    }
    return { state: await response.json(), error: '' };
  } catch (error) {
    return { state: null, error: 'FocusFlow ist nicht erreichbar. Ist der lokale Server gestartet?' };
  }
}

function focusSessionActive(timer) {
  return Boolean(timer && timer.active && timer.phase === 'focus' && timer.status !== 'completed');
}

function buildRules(config, timer, now) {
  const rules = [];
  if (!config.enabled) return rules;
  const profile = activeProfile(config);
  const blocking = focusSessionActive(timer);
  const temporary = (config.temporaryBlocks || []).filter((block) => {
    const until = Date.parse(block.until);
    return block.pattern && Number.isFinite(until) && until > now;
  });

  const allow = new Set();
  if (blocking) {
    for (const entry of [...profile.allowlist, ...profile.exceptions]) {
      const filter = ruleFilter(entry);
      if (filter) allow.add(filter);
    }
  }
  let id = RULE_START;
  for (const filter of allow) {
    rules.push({
      id: id++,
      priority: 2,
      action: { type: 'allow' },
      condition: { urlFilter: filter, resourceTypes: ['main_frame'] },
    });
  }

  const patterns = new Set();
  if (blocking) {
    for (const entry of profile.blocklist) {
      const pattern = normalizePattern(entry);
      if (pattern) patterns.add(pattern);
    }
  }
  for (const block of temporary) {
    const pattern = normalizePattern(block.pattern);
    if (pattern) patterns.add(pattern);
  }

  for (const pattern of patterns) {
    const filter = ruleFilter(pattern);
    if (!filter || id >= RULE_END) continue;
    rules.push({
      id: id++,
      priority: 1,
      action: {
        type: 'redirect',
        redirect: { extensionPath: `/block.html?site=${encodeURIComponent(pattern)}` },
      },
      condition: { urlFilter: filter, resourceTypes: ['main_frame'] },
    });
  }
  return rules;
}

async function replaceRules(rules) {
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing
    .filter((rule) => rule.id >= RULE_START && rule.id < RULE_END)
    .map((rule) => rule.id);
  try {
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules: rules });
  } catch (error) {
    // Manche Chrome-Versionen akzeptieren keine Query-Parameter in extensionPath.
    const fallback = rules.map((rule) => {
      if (rule.action && rule.action.redirect && rule.action.redirect.extensionPath) {
        return {
          ...rule,
          action: { ...rule.action, redirect: { extensionPath: '/block.html' } },
        };
      }
      return rule;
    });
    try {
      await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules: fallback });
      console.warn('[FocusFlow] Regeln ohne Seitenparameter angewendet.', error);
    } catch (secondError) {
      console.error('[FocusFlow] Blockierregeln konnten nicht gesetzt werden:', secondError);
    }
  }
}

function badgeFor(timer, blocking, temporaryActive) {
  chrome.action.setBadgeBackgroundColor({ color: '#818CF8' });
  if (blocking) {
    chrome.action.setBadgeText({ text: temporaryActive ? '!' : 'FF' });
  } else if (temporaryActive) {
    chrome.action.setBadgeText({ text: '!' });
  } else {
    chrome.action.setBadgeText({ text: '' });
  }
}

async function syncNow() {
  const config = await getConfig();
  const now = Date.now();
  const { state, error } = await fetchTimer(config);
  if (state && state.serverNow && state.phaseEndsAt) {
    const offset = Date.parse(state.serverNow) - now;
    state.remainingSeconds = Math.max(0, Math.ceil((Date.parse(state.phaseEndsAt) - (now + offset)) / 1000));
  }
  const temporaryActive = (config.temporaryBlocks || []).some((block) => {
    const until = Date.parse(block.until);
    return block.pattern && Number.isFinite(until) && until > now;
  });
  const blocking = focusSessionActive(state);
  await replaceRules(buildRules(config, state, now));
  badgeFor(state, blocking, temporaryActive);
  await chrome.storage.local.set({
    lastTimerState: state,
    lastSyncAt: new Date().toISOString(),
    lastSyncError: error || '',
    temporaryActive,
  });
  return { state, error, temporaryActive, focusActive: blocking, profileName: activeProfile(config).name };
}

async function postJson(path, body, token) {
  const config = await getConfig();
  const response = await fetch(`${cleanApiUrl(config.apiUrl)}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-extension-token': token || config.token,
    },
    body: JSON.stringify(body || {}),
  });
  if (!response.ok) {
    let message = `Server antwortet mit ${response.status}.`;
    try {
      const data = await response.json();
      if (data && data.error) message = data.error;
    } catch {
      // ignorieren
    }
    throw new Error(message);
  }
  return response.json().catch(() => ({}));
}

async function endSession() {
  const config = await getConfig();
  if (!config.token) throw new Error('Kein Erweiterungs-Token gespeichert.');
  const result = await postJson('/api/extension/end-session', {}, config.token);
  await syncNow();
  return result;
}

async function reportBlocked(domain, url) {
  if (!domain) return;
  try {
    await postJson('/api/extension/blocked', { domain, url: url || '' });
  } catch (error) {
    console.warn('[FocusFlow] Blockierten Aufruf nicht gemeldet:', error);
  }
}

async function getLastUrl(tabId) {
  if (typeof tabId !== 'number') return '';
  try {
    const stored = await chrome.storage.session.get(`lastUrl_${tabId}`);
    return stored[`lastUrl_${tabId}`] || '';
  } catch {
    return '';
  }
}

async function setLastUrl(tabId, url) {
  if (typeof tabId !== 'number' || !url) return;
  try {
    await chrome.storage.session.set({ [`lastUrl_${tabId}`]: url });
  } catch {
    // storage.session ist nicht in jedem Browser verfügbar.
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('focusflow-sync', { periodInMinutes: 0.5 });
  void syncNow();
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create('focusflow-sync', { periodInMinutes: 0.5 });
  void syncNow();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'focusflow-sync') void syncNow();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.apiUrl || changes.token || changes.enabled || changes.profiles || changes.activeProfileId || changes.temporaryBlocks)) {
    void syncNow();
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url && /^https?:\/\//i.test(changeInfo.url)) {
    void setLastUrl(tabId, changeInfo.url);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const action = message && message.type;
  (async () => {
    try {
      if (action === 'getState') {
        const result = await syncNow();
        const blockedUrl = (await getLastUrl(sender.tab && sender.tab.id)) || '';
        sendResponse({ ok: true, ...result, blockedUrl });
        return;
      }
      if (action === 'resync') {
        const result = await syncNow();
        sendResponse({ ok: true, ...result });
        return;
      }
      if (action === 'endSession') {
        const result = await endSession();
        sendResponse({ ok: true, result });
        return;
      }
      if (action === 'reportBlocked') {
        await reportBlocked(message.domain, message.url);
        sendResponse({ ok: true });
        return;
      }
      if (action === 'openFocus') {
        const config = await getConfig();
        await chrome.tabs.create({ url: `${cleanApiUrl(config.apiUrl)}/fokus` });
        sendResponse({ ok: true });
        return;
      }
      if (action === 'openOptions') {
        await chrome.runtime.openOptionsPage();
        sendResponse({ ok: true });
        return;
      }
      if (action === 'returnToPage') {
        const tabId = sender.tab && sender.tab.id;
        let target = message.url || (await getLastUrl(tabId));
        if (!/^https?:\/\//i.test(target)) {
          sendResponse({ ok: false, error: 'Ursprüngliche Seite ist unbekannt.' });
          return;
        }
        if (typeof tabId === 'number') await chrome.tabs.update(tabId, { url: target });
        sendResponse({ ok: true });
        return;
      }
      sendResponse({ ok: false, error: 'Unbekannte Aktion.' });
    } catch (error) {
      sendResponse({ ok: false, error: error instanceof Error ? error.message : 'Unbekannter Fehler.' });
    }
  })();
  return true;
});

chrome.alarms.create('focusflow-sync', { periodInMinutes: 0.5 });
