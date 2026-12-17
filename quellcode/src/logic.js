// Datenmodell, Demodaten, Migration und Berechnungen der Notenliste (Version 2)

export const STORAGE_KEY = 'notenliste.v2';
export const LEGACY_KEY = 'notenliste.v1';

export const LESSON_GRADES = [
  { key: '++', value: 1, label: '++' },
  { key: '+', value: 2, label: '+' },
  { key: 'o', value: 3, label: 'o' },
  { key: '-', value: 4, label: '-' },
  { key: '--', value: 5, label: '--' },
  { key: 'fehlt', value: null, label: 'Fehlt' },
];
export const GRADE_VALUE = { '++': 1, '+': 2, o: 3, '-': 4, '--': 5, fehlt: null };

export const TAG_CATS = {
  pos: { label: 'Positiv' },
  orga: { label: 'Orga' },
  stoer: { label: 'Störung' },
};

export const uid = () =>
  Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

const iso = (d) => {
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
};
export const todayISO = () => iso(new Date());
const isoDaysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };

export function currentSchoolYear(date = new Date()) {
  const y = date.getFullYear();
  const start = date.getMonth() >= 7 ? y : y - 1; // Schuljahr beginnt im August
  return `${start}/${String((start + 1) % 100).padStart(2, '0')}`;
}
export function shiftSchoolYear(sy, delta) {
  const start = Number(String(sy).slice(0, 4)) + delta;
  return `${start}/${String((start + 1) % 100).padStart(2, '0')}`;
}
export const currentHalf = (date = new Date()) => (date.getMonth() >= 7 || date.getMonth() === 0 ? 1 : 2);

export const fmtDate = (s) => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${d}.${m}.${y}`; };
export const fmtDateShort = (s) => { if (!s) return ''; const [, m, d] = s.split('-'); return `${d}.${m}.`; };
export const weekday = (s) => (s ? ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][new Date(s + 'T12:00:00').getDay()] : '');
export const fmtNum = (n, digits = 2) => (n == null || Number.isNaN(n) ? '–' : n.toFixed(digits).replace('.', ','));

// Einzelnote so anzeigen, wie sie eingetippt wurde: 1,7 -> 2+, 3,3 -> 3-, 2,0 -> 2, sonst mit Komma
export function fmtGrade(v) {
  if (v == null || Number.isNaN(v)) return '–';
  const r = Math.round(v * 10) / 10;
  const f = Math.floor(r + 1e-9), d = Math.round((r - f) * 10);
  if (d === 0) return String(f);
  if (d === 7 && f + 1 <= 6) return `${f + 1}+`;
  if (d === 3) return `${f}-`;
  return r.toFixed(1).replace('.', ',');
}

export function parseGrade(raw) {
  if (raw == null) return { ok: true, value: null };
  const s = String(raw).trim().replace(/\s+/g, '').replace('–', '-').replace(',', '.');
  if (s === '') return { ok: true, value: null };
  let v;
  const t = s.match(/^([1-6])([+-])$/);
  if (t) v = Number(t[1]) + (t[2] === '+' ? -0.3 : 0.3);
  else if (/^\d(\.\d{1,2})?$/.test(s)) v = Number(s);
  else return { ok: false };
  v = Math.round(v * 10) / 10;
  if (v < 1 || v > 6) return { ok: false };
  return { ok: true, value: v };
}

export const subjectKey = (s) => {
  const k = String(s || '').trim().toLowerCase();
  if (k === 'mathe' || k === 'm') return 'mathematik';
  if (k === 'e' || k === 'engl') return 'englisch';
  if (k === 'd') return 'deutsch';
  return k;
};

// Startwerte nach den schulinternen Lehrplänen (Sek I):
// Mathematik: SoMi zählt 40 % neben den Klassenarbeiten (60 %). LZK gehören zur SoMi.
// Physik: keine Klassenarbeiten, Gesamt = SoMi; Tests 15–20 % (Startwert 20 %), Rest Mitarbeit.
export const subjectKind = (subject) => { const t = String(subject || '').trim().toLowerCase(); return t.startsWith('mathe') ? 'M' : t.startsWith('phys') ? 'P' : ''; };
export const hasKA = (course) => !course || subjectKind(course.subject) !== 'P';
export const defaultSettings = (subject) => (subjectKind(subject) === 'P' ? { kaShare: 0, lzkShare: 20 } : subjectKind(subject) === 'M' ? { kaShare: 60, lzkShare: 30 } : { kaShare: 50, lzkShare: 30 });
export const defaultPrefs = () => ({ egLower: 3.0, egUpper: 3.6, eg7double: true, egSubject: 'Mathematik', gradeKey: defaultKey() });

// Notenschlüssel für Klassenarbeiten: ab wie viel Prozent der Punkte gibt es Note 1 bis 5 (darunter 6)
// Zwei Schlüssel laut Lehrplan: mit E/G-Differenzierung (Mathe ab 7.2: erst binnendifferenziert, ab 8 äußere Differenzierung)
// und ohne (Mathe 5 bis 7.1, Physik, andere). Bei Klasse 7 entscheidet das Datum der Prüfung.
export const defaultKey = () => ({ bounds: [87, 73, 59, 45, 18], tendency: true });
export const plainKey = () => ({ bounds: [85, 70, 55, 40, 20] });
export const usesEGKey = (course, date) => {
  if (!course) return true;
  if (subjectKind(course.subject) !== 'M') return false;
  const g = Number(course.grade);
  return g >= 8 || (g === 7 && (!date || halfOfDate(date) === 2));
};
export const getKey = (prefs, course, date) => {
  const main = { ...defaultKey(), ...((prefs && prefs.gradeKey) || {}) };
  if (usesEGKey(course, date)) return main;
  return { ...plainKey(), ...((prefs && prefs.gradeKeyPlain) || {}), tendency: main.tendency };
};
export function gradeFromPoints(points, max, key) {
  if (points == null || !(max > 0)) return null;
  const k = key || defaultKey();
  const p = Math.max(0, Math.min(100, (points / max) * 100));
  let g = 6;
  for (let i = 0; i < 5; i++) if (p >= k.bounds[i]) { g = i + 1; break; }
  if (!k.tendency || g === 6) return g;
  const hi = g === 1 ? 100 : k.bounds[g - 2], lo = k.bounds[g - 1];
  const pos = hi > lo ? (p - lo) / (hi - lo) : 0.5;
  if (pos >= 2 / 3 && g > 1) return Math.round((g - 0.3) * 10) / 10;
  if (pos < 1 / 3) return Math.round((g + 0.3) * 10) / 10;
  return g;
}
export const parsePoints = (raw) => {
  const t = String(raw ?? '').trim().replace(',', '.');
  if (t === '') return { ok: true, value: null };
  const v = Number(t);
  return Number.isFinite(v) && v >= 0 ? { ok: true, value: Math.round(v * 2) / 2 } : { ok: false };
};
// Notenschlüssel über die Defizitschwelle: ab der Schwelle gibt es mindestens 4-, darüber wird gleichmäßig
// bis zur Höchstpunktzahl verteilt (1 bis 4-). Darunter 5+ bis 5- bis 40 % der Schwelle, sonst 6.
const STEPS_T = [1, 1.3, 1.7, 2, 2.3, 2.7, 3, 3.3, 3.7, 4, 4.3];
export function deficitSteps(max, D, tendency) {
  const upper = tendency ? STEPS_T : [1, 2, 3, 4];
  const w = (max - D) / upper.length;
  const out = upper.map((g, i) => ({ g, from: max - (i + 1) * w }));
  out[out.length - 1].from = D;
  const lo5 = 0.4 * D;
  const lower = tendency ? [4.7, 5, 5.3] : [5];
  const w5 = (D - lo5) / lower.length;
  lower.forEach((g, i) => out.push({ g, from: D - (i + 1) * w5 }));
  out[out.length - 1].from = lo5;
  out.push({ g: 6, from: 0 });
  return out;
}
export function gradeFromDeficit(points, max, D, tendency) {
  if (points == null || !(max > 0) || !(D > 0) || D >= max) return null;
  const steps = deficitSteps(max, D, tendency);
  for (const st of steps) if (points >= st.from - 1e-9) return st.g;
  return 6;
}
export function examGrade(x, points, prefs, course) {
  if (points == null) return null;
  const key = getKey(prefs, course, x.date);
  if (x.deficit > 0 && x.deficit < x.maxPoints) return gradeFromDeficit(points, x.maxPoints, x.deficit, key.tendency);
  return gradeFromPoints(points, x.maxPoints, key);
}

// Noten aller Punkte-Arbeiten neu berechnen (nach Änderung des Schlüssels oder der Höchstpunktzahl)
export function recomputePointExams(state, onlyCourseId) {
  state.courses.filter((c) => (onlyCourseId ? c.id === onlyCourseId : !c.archived)).forEach((c) => c.exams.forEach((x) => {
    if (!(x.maxPoints > 0) || !x.points) return;
    Object.entries(x.points).forEach(([pid, pts]) => { x.grades[pid] = examGrade(x, pts, state.prefs, c); });
  }));
}

export const TAGS_SEED = 2;
export const defaultTags = () => [
  { id: 't_gm', label: 'Gute Mitarbeit', cat: 'pos' },
  { id: 't_te', label: 'Tolle Erklärung', cat: 'pos' },
  { id: 't_ha', label: 'Hilft anderen', cat: 'pos' },
  { id: 't_vb', label: 'Vorbereitet', cat: 'pos' },
  { id: 't_gf', label: 'Gute Frage', cat: 'pos' },
  { id: 't_sg', label: 'Selbstständig gearbeitet', cat: 'pos' },
  { id: 't_tp', label: 'An der Tafel präsentiert', cat: 'pos' },
  { id: 't_hf', label: 'Heft fehlt', cat: 'orga' },
  { id: 't_mf', label: 'Material fehlt', cat: 'orga' },
  { id: 't_hv', label: 'HA vergessen', cat: 'orga' },
  { id: 't_vs', label: 'Verspätet', cat: 'orga' },
  { id: 't_tr', label: 'Taschenrechner fehlt', cat: 'orga' },
  { id: 't_uf', label: 'Unterschrift fehlt', cat: 'orga' },
  { id: 't_ab', label: 'Arbeitsblatt fehlt', cat: 'orga' },
  { id: 't_mg', label: 'Massiv gestört', cat: 'stoer' },
  { id: 't_hd', label: 'Handy', cat: 'stoer' },
  { id: 't_av', label: 'Arbeitsverweigerung', cat: 'stoer' },
  { id: 't_rr', label: 'Reinrufen', cat: 'stoer' },
  { id: 't_ng', label: 'Nebengespräche', cat: 'stoer' },
  { id: 't_rl', label: 'Respektlos', cat: 'stoer' },
];
const NEW_IN_SEED_2 = ['t_gf', 't_sg', 't_tp', 't_tr', 't_uf', 't_ab', 't_rr', 't_ng', 't_rl'];

export const emptyEntry = () => ({ grade: 'o', tags: [], note: '' });

export function newDraft(studentIds) {
  const entries = {};
  studentIds.forEach((id) => (entries[id] = emptyEntry()));
  return { id: null, date: todayISO(), topic: '', entries };
}

// Kursdaten ändern; unveränderte Startwerte folgen dem neuen Fach
export function editCourse(c, f) {
  const old = defaultSettings(c.subject);
  const untouched = !c.settings || (c.settings.kaShare === old.kaShare && c.settings.lzkShare === old.lzkShare);
  c.name = f.name; c.subject = f.subject; c.grade = f.grade; c.schoolYear = f.schoolYear; c.schedule = f.schedule || [];
  if (untouched) c.settings = defaultSettings(c.subject);
}
export function newCourse({ name, subject, grade, schoolYear, studentIds = [], schedule = [] }) {
  return {
    id: 'k' + uid(), name, subject, grade: Number(grade) || null, schoolYear: schoolYear || currentSchoolYear(), schedule,
    archived: false, archivedAt: null, studentIds, settings: defaultSettings(subject), lessons: [], exams: [], draft: null,
    finalized: {}, createdAt: todayISO(),
  };
}

/* ---------- Demodaten ---------- */

export function demoState() {
  const sy = currentSchoolYear();
  const sy6 = shiftSchoolYear(sy, -1);
  const sy5 = shiftSchoolYear(sy, -2);
  const syStart5 = Number(sy5.slice(0, 4));
  const names = ['Ali K.', 'Ben M.', 'Clara S.', 'Deniz Y.', 'Emma W.', 'Finn H.', 'Greta L.', 'Hamza O.'];
  const pupils = names.map((name, i) => ({ id: 's' + (i + 1), name }));
  pupils[3].info = { nta: true, ntaText: '25 % mehr Zeit bei Klassenarbeiten', foerder: '', foerderText: '', notes: [{ id: 'n1', date: todayISO(), text: 'Info von der Klassenleitung: Lese-Rechtschreib-Schwäche, Rechtschreibung in Mathe nicht bewerten.' }] };
  pupils[6].info = { nta: false, ntaText: '', foerder: 'Lernen', foerderText: 'zieldifferent', notes: [] };
  const ids = pupils.map((p) => p.id);
  const E = (grade, tags = [], note = '') => ({ grade, tags, note });

  const course = {
    ...newCourse({ name: '7b', subject: 'Mathematik', grade: 7, schoolYear: sy, studentIds: ids }),
    id: 'k_7b',
    schedule: [{ day: 1, time: '08:00' }, { day: 3, time: '09:50' }, { day: 4, time: '11:40' }, { day: 5, time: '08:00' }],
    lessons: [
      { id: 'l1', date: isoDaysAgo(15), topic: 'Einführung lineare Funktionen', entries: {
        s1: E('+', ['t_gm']), s2: E('o'), s3: E('++', ['t_te', 't_gm']), s4: E('-', ['t_vs']),
        s5: E('+', ['t_vb']), s6: E('o', ['t_tr']), s7: E('+', ['t_gf']), s8: E('--', ['t_mg', 't_rr'], 'Mehrfach ermahnt, Sitzplatz getauscht') } },
      { id: 'l2', date: isoDaysAgo(13), topic: 'Steigungsdreieck', entries: {
        s1: E('o'), s2: E('-', ['t_hf', 't_ng']), s3: E('++', ['t_ha']), s4: E('o', ['t_vs']),
        s5: E('+', ['t_gm']), s6: E('o', ['t_mf']), s7: E('o'), s8: E('-', ['t_hd']) } },
      { id: 'l3', date: isoDaysAgo(8), topic: 'Funktionsgleichung aufstellen', entries: {
        s1: E('+', ['t_gm', 't_sg']), s2: E('--', ['t_hv', 't_hd'], 'Handy eingesammelt'), s3: E('+', ['t_tp']), s4: E('o'),
        s5: E('fehlt'), s6: E('-', ['t_hf']), s7: E('+', ['t_te']), s8: E('o', ['t_uf']) } },
      { id: 'l4', date: isoDaysAgo(6), topic: 'Übungsstunde: Anwendungsaufgaben', entries: {
        s1: E('++', ['t_te', 't_ha']), s2: E('-', ['t_hf', 't_av']), s3: E('++', ['t_gm']), s4: E('+', ['t_gm'], 'Deutlich engagierter als zuletzt'),
        s5: E('+', ['t_gm']), s6: E('o', ['t_mf']), s7: E('o', ['t_ng']), s8: E('o', ['t_vb']) } },
    ],
    exams: [
      { id: 'e1', title: 'KA 1: Lineare Funktionen', type: 'KA', date: isoDaysAgo(3), weight: 1,
        grades: { s1: 2.3, s2: 4.0, s3: 1.3, s4: 3.9, s5: 2.0, s6: 3.0, s7: 2.7, s8: 4.3 } },
      { id: 'e2', title: 'LZK: Bruchrechnung', type: 'LZK', date: isoDaysAgo(20), weight: 0.5,
        grades: { s1: 2.0, s2: 4.5, s3: 1.0, s4: 3.0, s5: 2.5, s6: 3.5, s7: 2.0, s8: null } },
    ],
  };

  const archived = {
    ...newCourse({ name: '6b', subject: 'Mathematik', grade: 6, schoolYear: sy6, studentIds: ids }),
    id: 'k_6b', archived: true, archivedAt: `${syStart5 + 2}-07-10`,
    exams: [
      { id: 'a1', title: 'KA 1: Teilbarkeit', type: 'KA', date: `${syStart5 + 1}-10-15`, weight: 1, grades: { s1: 2.7, s2: 3.3, s3: 1.7, s4: 3.0, s5: 2.0, s6: 3.3, s7: 2.3, s8: 4.7 } },
      { id: 'a2', title: 'KA 2: Brüche', type: 'KA', date: `${syStart5 + 1}-12-03`, weight: 1, grades: { s1: 2.3, s2: 3.7, s3: 1.3, s4: 3.7, s5: 2.3, s6: 3.0, s7: 2.0, s8: 4.3 } },
      { id: 'a3', title: 'KA 3: Dezimalzahlen', type: 'KA', date: `${syStart5 + 2}-03-11`, weight: 1, grades: { s1: 2.0, s2: 3.7, s3: 1.0, s4: 3.3, s5: 2.0, s6: 3.0, s7: 2.7, s8: 4.0 } },
      { id: 'a4', title: 'KA 4: Prozente', type: 'KA', date: `${syStart5 + 2}-05-20`, weight: 1, grades: { s1: 2.3, s2: 4.0, s3: 1.3, s4: 3.0, s5: 1.7, s6: 3.3, s7: 2.3, s8: 3.7 } },
    ],
  };

  // Zeugnisnoten Jg. 5 und 6 (5.1, 5.2, 6.1, 6.2) und KA-Noten Jg. 5 je Schüler
  const zeug = {
    s1: [3, 2, 3, 2], s2: [3, 3, 3, 4], s3: [1, 1, 2, 1], s4: [4, 4, 3, 3],
    s5: [2, 2, 2, 2], s6: [3, 3, 3, 3], s7: [2, 3, 2, 2], s8: [4, 5, 4, 4],
  };
  const ka5 = {
    s1: [2.7, 2.3, 2.3], s2: [2.7, 3.0, 3.3], s3: [1.3, 1.0, 1.7], s4: [4.0, 3.7, 4.3],
    s5: [2.0, 2.3, 1.7], s6: [3.0, 2.7, 3.3], s7: [2.3, 2.7, 3.0], s8: [4.3, 4.7, 4.0],
  };
  const history = {};
  ids.forEach((id) => {
    const h = [];
    const z = zeug[id];
    [[5, 1, sy5], [5, 2, sy5], [6, 1, sy6], [6, 2, sy6]].forEach(([g, half, year], i) => {
      h.push({ id: `${id}_z${i}`, kind: 'zeugnis', subject: 'Mathematik', grade: g, half, schoolYear: year, value: z[i], courseId: g === 6 ? 'k_6b' : null });
    });
    ['KA 1: Natürliche Zahlen', 'KA 2: Geometrie', 'KA 3: Größen'].forEach((title, i) => {
      h.push({ id: `${id}_k5${i}`, kind: 'ka', subject: 'Mathematik', grade: 5, half: i < 2 ? 1 : 2, schoolYear: sy5, title, value: ka5[id][i], date: `${syStart5 + (i < 2 ? 0 : 1)}-${['10-20', '12-10', '04-22'][i]}` });
    });
    archived.exams.forEach((x) => {
      if (x.grades[id] != null) h.push({ id: `${id}_${x.id}`, kind: 'ka', subject: 'Mathematik', grade: 6, half: x.date.slice(5, 7) >= '08' ? 1 : 2, schoolYear: sy6, title: x.title, value: x.grades[id], date: x.date, courseId: 'k_6b', examId: x.id });
    });
    history[id] = h;
  });
  archived.finalized = { '1': true, '2': true };

  return {
    version: 2, isDemo: true, pupils, tags: defaultTags(), tagsSeed: TAGS_SEED,
    courses: [course, archived], history, prefs: defaultPrefs(),
  };
}

export function emptyState() {
  return { version: 2, pupils: [], tags: defaultTags(), tagsSeed: TAGS_SEED, courses: [], history: {}, prefs: defaultPrefs() };
}

/* ---------- Laden, Migration, Prüfen ---------- */

export function migrateV1(s) {
  const sy = currentSchoolYear();
  const courses = (s.classes || []).map((c) => {
    const st = s.students.filter((x) => x.classId === c.id);
    const m = String(c.name).match(/\d+/);
    return {
      ...newCourse({ name: c.name, subject: c.subject || '', grade: m ? Number(m[0]) : null, schoolYear: sy, studentIds: st.map((x) => x.id) }),
      id: c.id,
      settings: (s.settings && s.settings[c.id]) || defaultSettings(),
      lessons: s.lessons.filter((l) => l.classId === c.id).map(({ classId, ...l }) => l),
      exams: s.exams.filter((x) => x.classId === c.id).map(({ classId, ...x }) => x),
      draft: s.drafts && s.drafts[c.id] ? (({ classId, ...d }) => d)(s.drafts[c.id]) : null,
    };
  });
  return normalize({
    version: 2, pupils: s.students.map((x) => ({ id: x.id, name: x.name })), tags: s.tags || defaultTags(), tagsSeed: 1,
    courses, history: {}, prefs: defaultPrefs(),
  });
}

export function isValidState(s) {
  if (!s || typeof s !== 'object') return false;
  if (s.version === 2) return Array.isArray(s.pupils) && Array.isArray(s.courses);
  return Array.isArray(s.classes) && Array.isArray(s.students) && Array.isArray(s.lessons) && Array.isArray(s.exams);
}

export function normalize(s) {
  if (s.version !== 2) return migrateV1(s);
  const out = {
    version: 2,
    isDemo: !!s.isDemo,
    pupils: s.pupils || [],
    tags: Array.isArray(s.tags) ? s.tags : defaultTags(),
    tagsSeed: s.tagsSeed || 1,
    courses: (s.courses || []).map((c) => ({ finalized: {}, draft: null, settings: defaultSettings(c.subject), lessons: [], exams: [], studentIds: [], ...c })),
    history: s.history || {},
    prefs: { ...defaultPrefs(), ...(s.prefs || {}) },
  };
  if (out.tagsSeed < TAGS_SEED) {
    const have = new Set(out.tags.map((t) => t.id));
    const labels = new Set(out.tags.map((t) => t.label.toLowerCase()));
    defaultTags().forEach((t) => { if (NEW_IN_SEED_2.includes(t.id) && !have.has(t.id) && !labels.has(t.label.toLowerCase())) out.tags.push(t); });
    out.tagsSeed = TAGS_SEED;
  }
  // Einmalig: unveränderte alte Startwerte (50/30) auf die Lehrplan-Werte umstellen, Punkte-Noten neu rechnen
  if (!(s.prefs && s.prefs.lehrplan)) {
    out.courses.forEach((c) => {
      if (c.settings && c.settings.kaShare === 50 && c.settings.lzkShare === 30) c.settings = defaultSettings(c.subject);
    });
    recomputePointExams(out);
  }
  out.prefs.lehrplan = 1;
  // Halbjahr nachtragen: offene Kurse → alles ins 1. Halbjahr; ganz abgeschlossene Kurse → nach Datum
  out.courses.forEach((c) => {
    const byDate = c.finalized && c.finalized[1] && c.finalized[2];
    const fix = (x) => (x.half === 1 || x.half === 2 ? x : { ...x, half: byDate ? halfOfDate(x.date) : 1 });
    if ((c.lessons || []).some((x) => x.half !== 1 && x.half !== 2)) c.lessons = c.lessons.map(fix);
    if ((c.exams || []).some((x) => x.half !== 1 && x.half !== 2)) c.exams = c.exams.map(fix);
  });
  return out;
}

export function loadLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) { const s = JSON.parse(raw); if (isValidState(s)) return normalize(s); }
    const old = localStorage.getItem(LEGACY_KEY);
    if (old) { const s = JSON.parse(old); if (isValidState(s)) return normalize(s); }
  } catch (e) { /* Speicher nicht verfügbar */ }
  return demoState();
}
export function saveLocal(s) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); return true; } catch (e) { return false; }
}

/* ---------- Aufteilung in Sync-Dokumente ---------- */

export function toDocs(s) {
  const docs = { meta: { version: 2, isDemo: !!s.isDemo, pupils: s.pupils, tags: s.tags, tagsSeed: s.tagsSeed, prefs: s.prefs, courseOrder: s.courses.map((c) => c.id) } };
  s.courses.forEach((c) => { docs['c_' + c.id] = c; });
  Object.entries(s.history).forEach(([pid, entries]) => { if (entries && entries.length) docs['h_' + pid] = { pupilId: pid, entries }; });
  return docs;
}
export function fromDocs(docs) {
  const meta = docs.meta;
  if (!meta) return null;
  const courses = [];
  const history = {};
  Object.entries(docs).forEach(([id, d]) => {
    if (id.startsWith('c_')) courses.push(d);
    else if (id.startsWith('h_')) history[d.pupilId] = d.entries || [];
  });
  const order = meta.courseOrder || [];
  courses.sort((a, b) => {
    const ia = order.indexOf(a.id), ib = order.indexOf(b.id);
    return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib);
  });
  return normalize({ version: 2, isDemo: meta.isDemo, pupils: meta.pupils, tags: meta.tags, tagsSeed: meta.tagsSeed, prefs: meta.prefs, courses, history });
}

export function stableStringify(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
  if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
  return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + stableStringify(v[k])).join(',') + '}';
}

/* ---------- Berechnungen ---------- */

const wavg = (pairs) => {
  let sw = 0, sv = 0;
  pairs.forEach(([v, w]) => { if (v != null && w > 0) { sv += v * w; sw += w; } });
  return sw > 0 ? sv / sw : null;
};
const mix = (a, b, shareA) => {
  if (a == null && b == null) return null;
  if (a == null) return b;
  if (b == null) return a;
  return a * shareA + b * (1 - shareA);
};
// Zeugnis-Vorschlag mit Tendenz: auf Drittel runden (2,6 → 3+, 2,4 → 2-)
export const tendencyReport = (v) => (v == null ? null : Math.min(6, Math.max(1, Math.round(Math.round(v * 3) / 3 * 10) / 10)));
export const roundReport = (v) => (v == null ? null : Math.min(6, Math.max(1, Math.floor(v + 0.5 + 1e-9))));
// Gefährdet: Schnitt entspricht 4- oder schlechter (ab 4,17)
export const isAtRisk = (v) => v != null && tendencyReport(v) >= 4.3;
export const isKipp = (v) => {
  if (v == null) return false;
  const f = Math.round((v - Math.floor(v)) * 100);
  return f >= 40 && f <= 60;
};

// Halbjahre: Jede Stunde und jede Prüfung gehört zu einem Halbjahr (x.half). Bis das Halbjahreszeugnis
// gespeichert ist, landet alles Neue im 1., danach im 2. Halbjahr. Gerechnet wird je Halbjahr getrennt.
export const courseHalf = (course) => (course && course.finalized && course.finalized[1] ? 2 : 1);
export const itemHalf = (x) => (Number(x && x.half) === 2 ? 2 : 1);
export const inHalf = (list, half) => (half ? (list || []).filter((x) => itemHalf(x) === half) : list || []);

export function computeStudent(pid, course, tagsById, half = courseHalf(course)) {
  const settings = course.settings || defaultSettings(course.subject);
  const exams = inHalf(course.exams, half);
  const sorted = [...inHalf(course.lessons, half)].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const lessonVals = [];
  let missing = 0, late = 0, unexcused = 0;
  const tagCount = {};
  sorted.forEach((l) => {
    const e = l.entries[pid];
    if (!e) return;
    if (isAbsent(e)) missing++;
    if (isUnexcused(e)) unexcused++;
    if (isLate(e)) late++;
    const v = lessonValue(e);
    if (v != null) lessonVals.push(v);
    (e.tags || []).forEach((t) => { if (tagsById[t]) tagCount[t] = (tagCount[t] || 0) + 1; });
  });
  const lessonAvg = lessonVals.length ? lessonVals.reduce((a, b) => a + b, 0) / lessonVals.length : null;
  const kaAvg = wavg(exams.filter((x) => x.type === 'KA').map((x) => [x.grades[pid], Number(x.weight) || 0]));
  const lzkAvg = wavg(exams.filter((x) => x.type === 'LZK').map((x) => [x.grades[pid], Number(x.weight) || 0]));
  const somi = mix(lzkAvg, lessonAvg, settings.lzkShare / 100);
  const total = mix(kaAvg, somi, settings.kaShare / 100);
  let trend = null;
  if (lessonVals.length >= 2) {
    const h = Math.floor(lessonVals.length / 2);
    const a = lessonVals.slice(0, h).reduce((x, y) => x + y, 0) / h;
    const b = lessonVals.slice(lessonVals.length - h).reduce((x, y) => x + y, 0) / h;
    const d = a - b;
    trend = d >= 0.25 ? 'up' : d <= -0.25 ? 'down' : 'flat';
  }
  const tagList = Object.entries(tagCount).map(([id, n]) => ({ tag: tagsById[id], n }))
    .sort((a, b) => b.n - a.n || a.tag.label.localeCompare(b.tag.label, 'de'));
  return { lessonAvg, lessonCount: lessonVals.length, missing, unexcused, late, lzkAvg, kaAvg, somi, total, report: tendencyReport(total), risk: isAtRisk(total), absent: missing >= 3 && missing / (lessonVals.length + missing - unexcused) >= 0.2, trend, tagList };
}

// Sortierung nach Nachname: „Nachname, Vorname“ → Teil vor dem Komma, sonst letztes Wort
export const surnameKey = (name) => {
  const n = String(name || '').trim();
  if (n.includes(',')) return n.split(',')[0].trim() + ' ' + n.split(',').slice(1).join(',').trim();
  const parts = n.split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] + ' ' + parts.slice(0, -1).join(' ') : n;
};
export const compareNames = (a, b) => surnameKey(a).localeCompare(surnameKey(b), 'de', { sensitivity: 'base' }) || String(a).localeCompare(String(b), 'de');
// Kurse nach Klasse aufsteigend (5, 6, … 10), dann nach Name (8.1 vor 8.2), dann Fach
export const compareCourses = (a, b) => (Number(a.grade) || 99) - (Number(b.grade) || 99)
  || String(a.name || '').localeCompare(String(b.name || ''), 'de', { numeric: true }) || String(a.subject || '').localeCompare(String(b.subject || ''), 'de');
// Notenspiegel: Anzahl der Noten 1 bis 6 (2+ und 2- zählen als 2)
export const gradeCounts = (values) => {
  const c = [0, 0, 0, 0, 0, 0];
  values.filter((v) => v != null).forEach((v) => { c[Math.min(6, Math.max(1, Math.round(v))) - 1]++; });
  return c;
};
// Mehr als ein Drittel mangelhaft oder ungenügend: Klassenarbeit braucht die Zustimmung der Schulleitung
export const needsApproval = (counts) => { const n = counts.reduce((a, b) => a + b, 0); return n > 0 && (counts[4] + counts[5]) * 3 > n; };
export const sortByName = (list) => [...list].sort((a, b) => compareNames(a.name, b.name));

export function coursePupils(state, course) {
  const byId = Object.fromEntries(state.pupils.map((p) => [p.id, p]));
  return sortByName(course.studentIds.map((id) => byId[id]).filter(Boolean));
}

// Halbjahr festschreiben: Zeugnisnoten und KA-Noten in die Schülerakte übernehmen
export function finalizeHalf(state, courseId, half, finals, withKA) {
  const c = state.courses.find((x) => x.id === courseId);
  if (!c) return;
  c.studentIds.forEach((pid) => {
    const list = (state.history[pid] = state.history[pid] || []);
    const v = finals[pid];
    const zid = `${pid}_${c.id}_z${half}`;
    const i = list.findIndex((e) => e.id === zid);
    if (v != null) {
      const entry = { id: zid, kind: 'zeugnis', subject: c.subject, grade: c.grade, half, schoolYear: c.schoolYear, value: v, courseId: c.id };
      if (i >= 0) list[i] = entry; else list.push(entry);
    } else if (i >= 0) list.splice(i, 1);
  });
  if (withKA) copyKAToHistory(state, courseId);
  c.finalized = { ...(c.finalized || {}), [half]: true };
}

// Quartalsnoten (Klasse 9/10): Zwischenstand zur Quartalskonferenz in die Schülerakte, ohne das Halbjahr zu beenden
export const hasQuarters = (course) => Number(course && course.grade) >= 9 && Number(course.grade) <= 10;
export const quarterLabel = (half) => (Number(half) === 2 ? '3. Quartal' : '1. Quartal');
export function saveQuarter(state, courseId, half, finals) {
  const c = state.courses.find((x) => x.id === courseId);
  if (!c) return;
  c.studentIds.forEach((pid) => {
    const list = (state.history[pid] = state.history[pid] || []);
    const v = finals[pid];
    const qid = `${pid}_${c.id}_q${half}`;
    const i = list.findIndex((e) => e.id === qid);
    if (v != null) {
      const entry = { id: qid, kind: 'quartal', subject: c.subject, grade: c.grade, half, schoolYear: c.schoolYear, value: v, courseId: c.id, title: `Quartalsnote (${quarterLabel(half)})` };
      if (i >= 0) list[i] = entry; else list.push(entry);
    } else if (i >= 0) list.splice(i, 1);
  });
  c.finalized = { ...(c.finalized || {}), [`q${half}`]: true };
}

// Alle KA-Noten eines Kurses in die Schülerakten übernehmen (bestehende Einträge werden aktualisiert)
export function copyKAToHistory(state, courseId) {
  const c = state.courses.find((x) => x.id === courseId);
  if (!c) return;
  c.studentIds.forEach((pid) => {
    const list = (state.history[pid] = state.history[pid] || []);
    c.exams.filter((x) => x.type === 'KA').forEach((x) => {
      const kid = `${pid}_${c.id}_${x.id}`;
      const j = list.findIndex((e) => e.id === kid);
      const g = x.grades[pid];
      if (g == null) { if (j >= 0) list.splice(j, 1); return; }
      const entry = { id: kid, kind: 'ka', subject: c.subject, grade: c.grade, half: itemHalf(x), schoolYear: c.schoolYear, title: x.title, value: g, date: x.date, courseId: c.id, examId: x.id };
      if (j >= 0) list[j] = entry; else list.push(entry);
    });
  });
}

// Folgekurs fürs nächste Schuljahr: gleiche Schüler, Klasse + 1, Name mit hochgezählter Zahl (7b → 8b, 8.1 E → 9.1 E)
export const nextSchoolYear = (sy) => { const a = parseInt(String(sy), 10); return Number.isFinite(a) ? `${a + 1}/${String((a + 2) % 100).padStart(2, '0')}` : currentSchoolYear(); };
export const nextCourseName = (name) => String(name || '').replace(/\d+/, (n) => String(Number(n) + 1));
export function followUpCourse(course, name, ids) {
  const c = newCourse({ name, subject: course.subject, grade: course.grade ? Number(course.grade) + 1 : null, schoolYear: nextSchoolYear(course.schoolYear), studentIds: (ids || course.studentIds).filter((id) => course.studentIds.includes(id)) });
  if (course.settings) c.settings = { ...course.settings };
  return c;
}
// Archivieren: KA-Noten sichern, Kurs schreibgeschützt ins Archiv legen
export function archiveCourse(state, courseId) {
  const c = state.courses.find((x) => x.id === courseId);
  if (!c) return;
  copyKAToHistory(state, courseId);
  c.archived = true;
  c.archivedAt = todayISO();
  c.draft = null;
}
export function restoreCourse(state, courseId) {
  const c = state.courses.find((x) => x.id === courseId);
  if (c) { c.archived = false; c.archivedAt = null; }
}

// Komplett löschen: Kurs, seine Noten in den Schülerakten und Schüler, die sonst nirgends vorkommen
export function deleteCourse(state, courseId) {
  const c = state.courses.find((x) => x.id === courseId);
  if (!c) return;
  state.courses = state.courses.filter((x) => x.id !== courseId);
  Object.keys(state.history).forEach((pid) => {
    state.history[pid] = state.history[pid].filter((e) => e.courseId !== courseId);
    if (!state.history[pid].length) delete state.history[pid];
  });
  const used = new Set(state.courses.flatMap((x) => x.studentIds));
  state.pupils = state.pupils.filter((p) => used.has(p.id) || (state.history[p.id] || []).length);
}
// Schülerakte endgültig löschen: aus allen Kursen, Stunden, Prüfungen und der Akte
export function deletePupil(state, pid) {
  state.pupils = state.pupils.filter((p) => p.id !== pid);
  delete state.history[pid];
  state.courses.forEach((c) => {
    c.studentIds = c.studentIds.filter((x) => x !== pid);
    c.lessons.forEach((l) => { if (l.entries) delete l.entries[pid]; });
    c.exams.forEach((x) => { if (x.grades) delete x.grades[pid]; if (x.points) delete x.points[pid]; });
    if (c.draft && c.draft.entries) delete c.draft.entries[pid];
    if (c.seating && c.seating.pos) delete c.seating.pos[pid];
  });
}
export const courseHistoryCount = (state, courseId) =>
  Object.values(state.history).reduce((n, list) => n + list.filter((e) => e.courseId === courseId).length, 0);
export const halfOfDate = (d) => { const m = Number(String(d).slice(5, 7)); return m >= 8 || m === 1 ? 1 : 2; };

export const periodKey = (e) => (Number(e.grade) || 0) * 10 + (Number(e.half) || 1);
export const periodLabel = (e) => `${e.grade || '?'}.${e.half || 1}`;

// Entwicklung eines Schülers in einem Fach bis zu einem Jahrgang (für die E/G-Einstufung)
export function developmentFor(state, pid, subject, maxGrade, prefs, tagsById) {
  const key = subjectKey(subject);
  const hist = (state.history[pid] || []).filter((e) => subjectKey(e.subject) === key && (!maxGrade || !e.grade || e.grade <= maxGrade));
  const zeugnis = hist.filter((e) => e.kind === 'zeugnis').sort((a, b) => periodKey(a) - periodKey(b));
  const ka = hist.filter((e) => e.kind === 'ka');
  // laufende Kurse: noch nicht festgeschriebene KAs und aktueller Schnitt
  const live = [];
  state.courses.filter((c) => subjectKey(c.subject) === key && c.studentIds.includes(pid) && (!maxGrade || !c.grade || c.grade <= maxGrade)).forEach((c) => {
    c.exams.filter((x) => x.type === 'KA' && x.grades[pid] != null && !ka.some((e) => e.examId === x.id && e.courseId === c.id))
      .forEach((x) => ka.push({ id: 'live_' + x.id, kind: 'ka', subject: c.subject, grade: c.grade, half: itemHalf(x), title: x.title, value: x.grades[pid], date: x.date, live: true }));
    if (c.archived) return;
    const r = computeStudent(pid, c, tagsById);
    if (r.total != null) live.push({ grade: c.grade, half: courseHalf(c), value: r.total, course: c });
  });
  const w = (g) => (prefs.eg7double && Number(g) === Number(maxGrade) ? 2 : 1);
  const zPairs = zeugnis.map((e) => [e.value, w(e.grade)]);
  // aktueller Schnitt zählt wie eine Zeugnisnote, solange das Halbjahr nicht festgeschrieben ist
  const liveUsed = live.filter((l) => !zeugnis.some((z) => z.grade === l.grade && z.half === l.half));
  liveUsed.forEach((l) => zPairs.push([l.value, w(l.grade)]));
  const zAvg = wavg(zPairs);
  const kaAvg = wavg(ka.map((e) => [e.value, w(e.grade)]));
  const parts = [zAvg, kaAvg].filter((v) => v != null);
  const score = parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : null;
  // Entwicklung: lineare Steigung der Zeugnisnoten über die Halbjahre (negativ = besser)
  const pts = [...zeugnis.map((e) => [periodIndex(e), e.value]), ...liveUsed.map((l) => [periodIndex(l), l.value])];
  let slope = null;
  if (pts.length >= 3) {
    const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
    const num = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0);
    const den = pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0);
    slope = den ? num / den : 0;
  }
  const trend = slope == null ? null : slope <= -0.15 ? 'up' : slope >= 0.15 ? 'down' : 'flat';
  let suggestion = null;
  if (score != null) suggestion = score <= prefs.egLower ? 'E' : score >= prefs.egUpper ? 'G' : '?';
  const kaByGrade = {};
  ka.forEach((e) => { (kaByGrade[e.grade] = kaByGrade[e.grade] || []).push(e.value); });
  return { zeugnis, ka, liveUsed, zAvg, kaAvg, score, trend, suggestion, kaByGrade };
}
const periodIndex = (e) => (Number(e.grade) || 0) * 2 + ((Number(e.half) || 1) - 1);

export function buildCSV(rows) {
  const trendTxt = { up: 'steigend', flat: 'konstant', down: 'fallend' };
  const head = ['Schüler', 'Bewertete Stunden', 'Fehlstunden', 'Stundenschnitt', 'LZK-Schnitt', 'SoMi', 'Schriftlich (KA)', 'Gesamt', 'Zeugnis-Vorschlag', 'Gefährdet', 'Tendenz', 'Beobachtungen'];
  return csv([head, ...rows.map(({ pupil, r }) => [
    pupil.name, r.lessonCount, r.missing, fmtNum(r.lessonAvg), fmtNum(r.lzkAvg), fmtNum(r.somi), fmtNum(r.kaAvg), fmtNum(r.total),
    r.report == null ? '' : fmtGrade(r.report), r.risk ? 'ja' : '', r.trend ? trendTxt[r.trend] : '', r.tagList.map((t) => `${t.n}x ${t.tag.label}`).join(', '),
  ])]);
}
export function csv(lines) {
  const esc = (v) => {
    const s = v == null || v === '–' ? '' : String(v);
    return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return '﻿' + lines.map((l) => l.map(esc).join(';')).join('\r\n');
}

/* ---------- Stundenplan ---------- */
export const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const WEEKDAYS_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const toMin = (t) => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
// Kurse von heute nach Uhrzeit, mit Kennzeichnung „jetzt“ (läuft gerade) und „als Nächstes“
export function todaysLessons(state, now = new Date()) {
  const day = now.getDay(), min = now.getHours() * 60 + now.getMinutes();
  const list = [];
  state.courses.filter((c) => !c.archived).forEach((c) => (c.schedule || []).filter((e) => e.day === day).forEach((e) => list.push({ course: c, time: e.time, start: toMin(e.time) })));
  list.sort((a, b) => a.start - b.start);
  let nextMarked = false;
  list.forEach((x) => {
    x.now = min >= x.start - 10 && min < x.start + 60;
    x.past = min >= x.start + 60;
    if (!x.now && !x.past && !nextMarked && !list.some((y) => y.now)) { x.next = true; nextMarked = true; }
  });
  return list;
}

/* ---------- Anwesenheit wie im Klassenbuch ---------- */
// Fehlen = Stundenbewertung „fehlt“; zu spät = Beobachtung „Verspätet“ (t_vs)
export const LATE_TAG = 't_vs';
// Art des Fehlens (e.absence): 'e' entschuldigt (Standard, ohne Wertung), 'u' unentschuldigt (zählt als 6),
// 's' Schulveranstaltung (keine Fehlzeit, ohne Wertung)
export const ABSENCE_TYPES = [['e', 'entschuldigt'], ['u', 'unentschuldigt'], ['s', 'Schulveranstaltung']];
export const UNEXCUSED_VALUE = 6;
export const absenceOf = (e) => (e && e.grade === 'fehlt' ? (e.absence === 'u' || e.absence === 's' ? e.absence : 'e') : null);
export const isAbsent = (e) => { const a = absenceOf(e); return a === 'e' || a === 'u'; };
export const isUnexcused = (e) => absenceOf(e) === 'u';
export const isSchoolEvent = (e) => absenceOf(e) === 's';
export const isLate = (e) => !!e && e.grade !== 'fehlt' && (e.tags || []).includes(LATE_TAG);
// Wert einer Stunde für den Schnitt: Bewertung, unentschuldigt = 6, sonst ohne Wertung
export const lessonValue = (e) => (!e ? null : e.grade === 'fehlt' ? (isUnexcused(e) ? UNEXCUSED_VALUE : null) : GRADE_VALUE[e.grade] ?? null);
const byDateAsc = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
// Alle Stunden eines Kurses (ganzes Schuljahr), in denen das Kind gefehlt hat oder zu spät kam
export function attendance(course, pid) {
  const ls = [...(course.lessons || [])].filter((l) => l.entries && l.entries[pid]).sort(byDateAsc);
  return { absent: ls.filter((l) => isAbsent(l.entries[pid])), unexcused: ls.filter((l) => isUnexcused(l.entries[pid])), event: ls.filter((l) => isSchoolEvent(l.entries[pid])), late: ls.filter((l) => isLate(l.entries[pid])), total: ls.length };
}
// Anwesenheit eines Kindes in einer Stunde setzen: 'da' | 'spaet' | 'fehlt' (+ Art 'e' | 'u' | 's')
export function setPresence(lesson, pid, status, absence) {
  if (!lesson.entries) lesson.entries = {};
  const e = lesson.entries[pid] || (lesson.entries[pid] = emptyEntry());
  e.tags = (e.tags || []).filter((t) => t !== LATE_TAG);
  if (status === 'fehlt') { e.grade = 'fehlt'; e.absence = absence || e.absence || 'e'; return; }
  delete e.absence;
  if (e.grade === 'fehlt') e.grade = 'o';
  if (status === 'spaet') e.tags.push(LATE_TAG);
}
export const presenceOf = (e) => (isAbsent(e) ? 'fehlt' : isLate(e) ? 'spaet' : 'da');
export const fmtDates = (ls, pid) => ls.map((l) => fmtDateShort(l.date) + (pid && isUnexcused(l.entries[pid]) ? ' unentsch.' : '')).join(', ');

/* ---------- Hinweise zu auffälligen Schülern ---------- */
// schwach: die letzten 3 bewerteten Stunden alle „-“ oder „--“; fehlt oft: in den letzten 5 Stunden mind. 3× gefehlt
export function courseAlerts(state, course) {
  const lessons = [...course.lessons].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const byId = Object.fromEntries(state.pupils.map((p) => [p.id, p]));
  const weak = [], absent = [];
  course.studentIds.forEach((pid) => {
    const es = lessons.map((l) => l.entries && l.entries[pid]).filter(Boolean);
    const graded = es.filter((e) => e.grade !== 'fehlt');
    const present = es.filter((e) => !isSchoolEvent(e));
    const last3 = graded.slice(-3);
    if (last3.length === 3 && last3.every((e) => (GRADE_VALUE[e.grade] || 0) >= 4)) weak.push(byId[pid]);
    const last5 = present.slice(-5);
    if (last5.filter(isAbsent).length >= 3) absent.push(byId[pid]);
  });
  return { weak: weak.filter(Boolean), absent: absent.filter(Boolean) };
}
