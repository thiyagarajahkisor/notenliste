// Synchronisation über eine Datei in Google Drive (notenliste-daten.json).
// Jedes Gerät hält den vollen Stand lokal. Abgeglichen wird je Dokument (Kurs, Schülerakte, Stammdaten):
// die jüngere Änderung gewinnt, gelöschte Dokumente werden als Grabstein mitgeführt.
import * as D from './drive.js';
import * as C from './crypto.js';
import { toDocs, fromDocs, stableStringify } from './logic.js';

const META_KEY = 'notenliste.syncmeta';
const TOMB_DAYS = 120;

const readMeta = () => { try { return JSON.parse(localStorage.getItem(META_KEY)); } catch (e) { return null; } };
const writeMeta = (m) => { try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch (e) { /* egal */ } };

export function createSync({ getState, replaceState, onStatus }) {
  const stored = readMeta();
  let meta = stored || { ts: {}, hash: {}, tomb: {}, synced: false };
  let status = { mode: 'starting', lastSync: null, error: null, email: D.accountEmail(), pending: false };
  let running = null, again = false, debounce = null, poll = null;
  let lockedRaw = null; // verschlüsselte Datei, für die auf diesem Gerät das Passwort fehlt
  const set = (patch) => { status = { ...status, ...patch }; onStatus(status); };

  // merkt sich, welche Dokumente sich lokal geändert haben (Zeitstempel je Dokument)
  function track(state, init) {
    const docs = toDocs(state);
    const now = Date.now();
    let changed = false;
    Object.entries(docs).forEach(([id, d]) => {
      const h = stableStringify(d);
      if (meta.hash[id] === h) return;
      meta.hash[id] = h;
      meta.ts[id] = init ? 0 : now;
      delete meta.tomb[id];
      changed = true;
    });
    Object.keys(meta.hash).forEach((id) => {
      if (!(id in docs)) { delete meta.hash[id]; delete meta.ts[id]; meta.tomb[id] = now; changed = true; }
    });
    if (changed) writeMeta(meta);
    return changed;
  }
  if (!stored) track(getState(), true);

  async function syncNow() {
    if (running) { again = true; return running; }
    if (!D.hasValidToken()) { set({ mode: D.wasSignedIn() ? 'expired' : 'signedout' }); return false; }
    running = (async () => {
      set({ mode: 'syncing', error: null });
      try {
        track(getState(), false);
        const localDocs = toDocs(getState());
        const localKey = stableStringify(localDocs);
        const { id, content } = await D.readData();
        let remote = null;
        const remoteEnc = !!content && C.isEncryptedText(content);
        if (content) {
          lockedRaw = content;
          const text = await C.unwrap(content); // wirft 'locked', wenn das Passwort fehlt: dann nichts schreiben
          lockedRaw = null;
          try { remote = JSON.parse(text); } catch (e) { remote = null; }
        }
        if (!status.email) D.fetchEmail().then((email) => email && set({ email }));

        const cur = getState();
        // Noch nie abgeglichen und nur Demodaten oder leer: den Stand aus Drive übernehmen, nichts überschreiben
        const adopt = !!remote && !meta.synced && (cur.isDemo || (!cur.courses.length && !cur.pupils.length));
        const rDocs = (remote && remote.docs) || {};
        const rTomb = (remote && remote.tomb) || {};
        const ids = new Set([...Object.keys(localDocs), ...Object.keys(rDocs), ...Object.keys(meta.tomb), ...Object.keys(rTomb)]);
        const docs = {}, ts = {}, tomb = {};
        ids.forEach((k) => {
          const lt = !adopt && k in localDocs ? (meta.ts[k] ?? 0) : -1;
          const lx = !adopt && k in meta.tomb ? meta.tomb[k] : -1;
          const rt = rDocs[k] ? rDocs[k].ts : -1;
          const rx = k in rTomb ? rTomb[k] : -1;
          const best = Math.max(lt, lx, rt, rx);
          if (best < 0) return;
          if (rt === best) { docs[k] = rDocs[k].data; ts[k] = rt; }
          else if (lt === best) { docs[k] = localDocs[k]; ts[k] = lt; }
          else if (k !== 'meta') tomb[k] = best;
        });
        if (!docs.meta) { docs.meta = localDocs.meta; ts.meta = meta.ts.meta ?? 0; }
        const cutoff = Date.now() - TOMB_DAYS * 86400000;
        Object.keys(tomb).forEach((k) => { if (tomb[k] < cutoff) delete tomb[k]; });

        // Hat sich lokal während des Ladens etwas geändert? Dann gleich noch einmal abgleichen.
        if (stableStringify(toDocs(getState())) !== localKey) { again = true; return true; }

        if (stableStringify(docs) !== localKey) {
          const s = fromDocs(docs);
          meta.hash = {}; Object.entries(toDocs(s)).forEach(([k, d]) => { meta.hash[k] = stableStringify(d); });
          replaceState(s);
        }
        meta.ts = { ...ts };
        Object.keys(meta.hash).forEach((k) => { if (!(k in meta.ts)) meta.ts[k] = Date.now(); });
        meta.tomb = tomb;
        meta.synced = true;
        writeMeta(meta);

        const fileDocs = {};
        Object.keys(docs).forEach((k) => { fileDocs[k] = { ts: meta.ts[k] ?? 0, data: docs[k] }; });
        const same = remote && remoteEnc === C.isOn() && stableStringify(remote.docs || {}) === stableStringify(fileDocs) && stableStringify(rTomb) === stableStringify(tomb);
        if (!same) {
          await D.writeData(id, await C.wrap(JSON.stringify({ app: 'notenliste', version: 3, savedAt: new Date().toISOString(), docs: fileDocs, tomb })));
        }
        set({ mode: 'synced', lastSync: new Date(), pending: false });
        return true;
      } catch (e) {
        if (e.code === 'locked') set({ mode: 'locked' });
        else if (e.code === 'token_expired') set({ mode: 'expired' });
        else if (!navigator.onLine || e instanceof TypeError) set({ mode: 'offline' });
        else set({ mode: 'error', error: e.message || 'Abgleich fehlgeschlagen' });
        return false;
      }
    })();
    try { return await running; } finally {
      running = null;
      if (again) { again = false; setTimeout(syncNow, 300); }
    }
  }

  function changed(state) {
    if (track(state, false)) {
      set({ pending: true });
      clearTimeout(debounce);
      debounce = setTimeout(() => { if (D.hasValidToken()) syncNow(); else if (D.wasSignedIn()) set({ mode: 'expired' }); }, 2500);
    }
  }

  async function start() {
    if (!D.getClientId()) { set({ mode: 'noconfig' }); return; }
    try { await D.initAuth(); } catch (e) { set({ mode: 'offline' }); return; }
    if (D.hasValidToken()) syncNow();
    else set({ mode: D.wasSignedIn() ? 'expired' : 'signedout' });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && D.hasValidToken()) syncNow();
      if (document.visibilityState === 'hidden' && status.pending && D.hasValidToken()) syncNow();
    });
    window.addEventListener('online', () => { if (D.hasValidToken()) syncNow(); });
    poll = setInterval(() => { if (document.visibilityState === 'visible' && D.hasValidToken()) syncNow(); }, 60000);
  }

  // Aus einem Tippen oder Runterwischen aufrufen: holt bei Bedarf zuerst die Google-Freigabe.
  function refresh(interactive) {
    if (!D.getClientId()) { set({ mode: 'noconfig' }); return Promise.resolve(false); }
    if (D.hasValidToken() && !interactive) return syncNow();
    const req = D.requestToken(!!interactive); // synchron im Tipp-Ereignis starten
    return req.then(() => D.fetchEmail()).then((email) => { set({ email }); return syncNow(); })
      .catch((e) => {
        const code = e && e.code;
        set({ mode: D.wasSignedIn() ? 'expired' : 'signedout', error: code === 'popup_closed' || code === 'access_denied' ? null : (code === 'popup_failed_to_open' ? 'Das Google-Fenster wurde blockiert.' : (e && e.message) || null) });
        return false;
      });
  }

  function signOut() {
    D.signOut();
    meta.synced = false;
    writeMeta(meta);
    set({ mode: 'signedout', email: '', lastSync: null });
  }

  async function reinit() { await start(); }

  // Passwort auf diesem Gerät eingeben, wenn die Drive-Datei verschlüsselt ist
  async function unlock(password) {
    if (!lockedRaw) return false;
    const ok = await C.unlock(password, lockedRaw);
    if (ok) { lockedRaw = null; await syncNow(); }
    return ok;
  }

  return { start, changed, refresh, signOut, reinit, syncNow, unlock, get status() { return status; } };
}
