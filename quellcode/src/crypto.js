// Verschlüsselung der Dateien in Google Drive (Ende-zu-Ende): AES-GCM 256, Schlüssel per PBKDF2 aus dem Passwort.
// Das Passwort verlässt das Gerät nie. Gespeichert wird nur der abgeleitete Schlüssel auf diesem Gerät.
const KEY_STORE = 'notenliste.crypt';
const ITER = 310000;
const te = new TextEncoder();
const td = new TextDecoder();

const b64 = (bytes) => { let s = ''; bytes.forEach((b) => { s += String.fromCharCode(b); }); return btoa(s); };
const unb64 = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
const read = () => { try { return JSON.parse(localStorage.getItem(KEY_STORE)); } catch (e) { return null; } };
const write = (v) => { try { v ? localStorage.setItem(KEY_STORE, JSON.stringify(v)) : localStorage.removeItem(KEY_STORE); } catch (e) { /* egal */ } };

async function derive(password, salt) {
  const base = await crypto.subtle.importKey('raw', te.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, 256);
  return new Uint8Array(bits);
}
const aes = (raw) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
const lockedError = (salt) => Object.assign(new Error('locked'), { code: 'locked', salt });

export const isEncryptedText = (text) => { try { const o = JSON.parse(text); return !!(o && o.enc === 1 && o.data); } catch (e) { return false; } };
// an: neue Dateien werden verschlüsselt. Schlüssel vorhanden, aber aus: alte verschlüsselte Dateien bleiben lesbar.
export const isOn = () => { const s = read(); return !!(s && s.key && !s.off); };

// Neues Passwort festlegen (auch zum Ändern): neuer Salt, ab jetzt wird damit verschlüsselt
export async function setPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const raw = await derive(password, salt);
  write({ salt: b64(salt), key: b64(raw) });
}
// Auf einem weiteren Gerät: Passwort eingeben, Schlüssel passend zum Salt der Datei ableiten und prüfen
export async function unlock(password, text) {
  const o = JSON.parse(text);
  const raw = await derive(password, unb64(o.salt));
  try {
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, await aes(raw), unb64(o.data));
  } catch (e) { return false; }
  write({ salt: o.salt, key: b64(raw) });
  return true;
}
export function turnOff() { const s = read(); if (s) write({ ...s, off: true }); }
export function forget() { write(null); }

export async function wrap(text) {
  const s = read();
  if (!s || !s.key || s.off) return text;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(unb64(s.key)), te.encode(text)));
  return JSON.stringify({ app: 'notenliste', enc: 1, salt: s.salt, iv: b64(iv), data: b64(ct) });
}
// Gibt den Klartext zurück. Verschlüsselt, aber kein passender Schlüssel: Fehler mit code 'locked'.
export async function unwrap(text) {
  let o;
  try { o = JSON.parse(text); } catch (e) { return text; }
  if (!(o && o.enc === 1 && o.data)) return text;
  const s = read();
  if (!s || !s.key || s.salt !== o.salt) throw lockedError(o.salt);
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, await aes(unb64(s.key)), unb64(o.data));
    return td.decode(pt);
  } catch (e) { throw lockedError(o.salt); }
}
