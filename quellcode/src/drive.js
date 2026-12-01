// Google-Anmeldung (Google Identity Services, Token-Modell) und Zugriff auf die eigene Datei in Google Drive.
// Berechtigung drive.file: Die App sieht nur Dateien, die sie selbst angelegt hat.
import * as C from './crypto.js';

export const DEFAULT_CLIENT_ID = __CLIENT_ID__;
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const TOKEN_KEY = 'notenliste.gtoken';
const IDS_KEY = 'notenliste.driveIds';
const CID_KEY = 'notenliste.clientId';
export const DATA_NAME = 'notenliste-daten.json';
const FOLDER_NAME = 'Notenliste';

export const getClientId = () => { try { return localStorage.getItem(CID_KEY) || DEFAULT_CLIENT_ID; } catch (e) { return DEFAULT_CLIENT_ID; } };
export const setClientId = (v) => { try { v ? localStorage.setItem(CID_KEY, v.trim()) : localStorage.removeItem(CID_KEY); } catch (e) { /* egal */ } };

const readJSON = (k) => { try { return JSON.parse(localStorage.getItem(k)) || null; } catch (e) { return null; } };
const writeJSON = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* egal */ } };

let token = readJSON(TOKEN_KEY); // {access_token, expires_at, email?}
let tokenClient = null;
let pending = null; // {resolve, reject}
let gisPromise = null;

export function loadGis() {
  if (window.google && window.google.accounts && window.google.accounts.oauth2) return Promise.resolve();
  if (!gisPromise) {
    gisPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { gisPromise = null; reject(new Error('gis_load')); };
      document.head.appendChild(s);
    });
  }
  return gisPromise;
}

export async function initAuth() {
  const cid = getClientId();
  if (!cid) return false;
  await loadGis();
  tokenClient = window.google.accounts.oauth2.initTokenClient({
    client_id: cid,
    scope: SCOPE,
    callback: (resp) => {
      const p = pending; pending = null;
      if (resp && resp.access_token) {
        token = { access_token: resp.access_token, expires_at: Date.now() + (Number(resp.expires_in) || 3600) * 1000, email: token && token.email };
        writeJSON(TOKEN_KEY, token);
        p && p.resolve(token);
      } else {
        p && p.reject(Object.assign(new Error((resp && resp.error) || 'auth_failed'), { code: (resp && resp.error) || 'auth_failed' }));
      }
    },
    error_callback: (err) => {
      const p = pending; pending = null;
      p && p.reject(Object.assign(new Error((err && err.type) || 'popup_failed'), { code: (err && err.type) || 'popup_failed' }));
    },
  });
  return true;
}

export const hasValidToken = () => !!(token && token.access_token && token.expires_at > Date.now() + 60000);
export const wasSignedIn = () => !!token;
export const accountEmail = () => (token && token.email) || '';

// Muss direkt aus einem Tippen/Klicken aufgerufen werden (Browser erlauben das Google-Fenster nur dann).
export function requestToken(interactive) {
  if (!tokenClient) return Promise.reject(Object.assign(new Error('not_ready'), { code: 'not_ready' }));
  if (pending) return new Promise((resolve, reject) => { const prev = pending; pending = { resolve: (t) => { prev.resolve(t); resolve(t); }, reject: (e) => { prev.reject(e); reject(e); } }; });
  return new Promise((resolve, reject) => {
    pending = { resolve, reject };
    tokenClient.requestAccessToken({ prompt: interactive ? 'select_account' : '', login_hint: token && token.email ? token.email : undefined });
  });
}

export function signOut() {
  if (token && token.access_token && window.google && window.google.accounts) {
    try { window.google.accounts.oauth2.revoke(token.access_token, () => {}); } catch (e) { /* egal */ }
  }
  token = null;
  writeJSON(TOKEN_KEY, null);
  writeJSON(IDS_KEY, null);
}

async function api(url, opts = {}) {
  if (!hasValidToken()) throw Object.assign(new Error('token_expired'), { code: 'token_expired' });
  const res = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + token.access_token, ...(opts.headers || {}) } });
  if (res.status === 401) { token = { ...token, expires_at: 0 }; writeJSON(TOKEN_KEY, token); throw Object.assign(new Error('token_expired'), { code: 'token_expired' }); }
  if (res.status === 404) throw Object.assign(new Error('not_found'), { code: 'not_found' });
  if (!res.ok) {
    let msg = res.statusText;
    try { const j = await res.json(); msg = (j.error && j.error.message) || msg; } catch (e) { /* egal */ }
    throw Object.assign(new Error(msg), { code: 'http_' + res.status });
  }
  return res;
}

export async function fetchEmail() {
  try {
    const r = await api('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)');
    const j = await r.json();
    const email = j.user && j.user.emailAddress;
    if (email) { token = { ...token, email }; writeJSON(TOKEN_KEY, token); }
    return email || '';
  } catch (e) { return ''; }
}

const q = (s) => encodeURIComponent(s);
async function findOne(query) {
  const r = await api(`https://www.googleapis.com/drive/v3/files?q=${q(query)}&spaces=drive&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc&pageSize=1`);
  const j = await r.json();
  return (j.files && j.files[0]) || null;
}
async function createFile(meta, content) {
  const boundary = 'nl' + Math.random().toString(36).slice(2);
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${content}\r\n--${boundary}--`;
  const r = await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink', { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body });
  return r.json();
}
async function folderId() {
  const ids = readJSON(IDS_KEY) || {};
  if (ids.folder) return ids.folder;
  let f = await findOne(`name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  if (!f) {
    const r = await api('https://www.googleapis.com/drive/v3/files?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }) });
    f = await r.json();
  }
  writeJSON(IDS_KEY, { ...ids, folder: f.id });
  return f.id;
}

// Liest die Datendatei. Ergebnis: {id, content} oder {id: null} wenn es noch keine gibt.
export async function readData() {
  const ids = readJSON(IDS_KEY) || {};
  let id = ids.data;
  if (!id) {
    const f = await findOne(`name='${DATA_NAME}' and trashed=false`);
    id = f ? f.id : null;
    if (id) writeJSON(IDS_KEY, { ...ids, data: id });
  }
  if (!id) return { id: null, content: null };
  try {
    const r = await api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, { cache: 'no-store' });
    return { id, content: await r.text() };
  } catch (e) {
    if (e.code === 'not_found') { writeJSON(IDS_KEY, { ...ids, data: null }); return readData(); }
    throw e;
  }
}

export async function writeData(id, content) {
  if (id) {
    await api(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: content });
    return id;
  }
  const parent = await folderId();
  const f = await createFile({ name: DATA_NAME, mimeType: 'application/json', parents: [parent] }, content);
  const ids = readJSON(IDS_KEY) || {};
  writeJSON(IDS_KEY, { ...ids, data: f.id });
  return f.id;
}

export async function writeBackup(plain) {
  const content = await C.wrap(plain);
  const now = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const name = `Notenliste-Backup ${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())} ${p(now.getHours())}-${p(now.getMinutes())}.json`;
  const parent = await folderId();
  const f = await createFile({ name, mimeType: 'application/json', parents: [parent] }, content);
  return { name, link: f.webViewLink || `https://drive.google.com/file/d/${f.id}/view` };
}

// Backups im Ordner auflisten und löschen (nur Dateien, die die App selbst angelegt hat)
export async function listBackups() {
  const parent = await folderId();
  const r = await api(`https://www.googleapis.com/drive/v3/files?q=${q(`'${parent}' in parents and name contains 'Notenliste-Backup' and trashed=false`)}&spaces=drive&fields=files(id,name,createdTime)&pageSize=200`);
  const j = await r.json();
  return j.files || [];
}
export async function deleteFile(id) {
  await api(`https://www.googleapis.com/drive/v3/files/${id}`, { method: 'DELETE' });
}
