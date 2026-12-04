import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import {
  ClipboardCheck, BookOpen, BarChart3, Settings, Plus, Trash2, Pencil, Check, X, ChevronLeft, ChevronDown, Download, Upload,
  RotateCcw, Copy, AlertTriangle, ShieldCheck, FileJson, RefreshCw, Cloud, CloudOff, HardDrive, Archive, GraduationCap,
  Search, FolderOpen, Layers, Smartphone, Loader2, FileSpreadsheet, SlidersHorizontal, LogIn, LogOut, MonitorDown, Share, MoreHorizontal, CalendarClock, Printer, Lock, KeyRound,
} from 'lucide-react';
import * as L from './logic.js';
import { createSync } from './sync.js';
import * as D from './drive.js';
import * as C from './crypto.js';
import { CHIP, gradeTone, btn, btnPrimary, btnGhost, input, card, label, Logo, Modal, ConfirmButton, ActionButton, Help, TrendIcon, EmptyState, Segmented } from './ui.jsx';
import { LessonTab, GradebookTab, DashboardTab, CourseAdminTab, CourseForm, CourseMenu, PlanModal, addNamesToCourse } from './course.jsx';

/* ---------- Plattform-Helfer ---------- */

const isTouch = () => window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;

// Datei an den Nutzer geben: auf iPad/Handy über das Teilen-Menü, sonst als Download
async function offerFile(filename, data, showFallback, notify) {
  const type = filename.endsWith('.csv') ? 'text/csv' : 'application/json';
  try {
    const file = new File([data], filename, { type });
    if (isTouch() && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: filename });
      return;
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return;
  }
  try {
    const url = URL.createObjectURL(new Blob([data], { type: type + ';charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    notify('Datei gespeichert: ' + filename);
  } catch (e) { showFallback({ filename, data }); }
}

// Installations-Angebot des Browsers (Chrome auf Mac und Android) merken
let installEvent = null;
const installListeners = new Set();
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; installListeners.forEach((f) => f(true)); });
window.addEventListener('appinstalled', () => { installEvent = null; installListeners.forEach((f) => f(false)); });
function useInstall() {
  const [can, setCan] = useState(!!installEvent);
  useEffect(() => { installListeners.add(setCan); return () => installListeners.delete(setCan); }, []);
  const install = async () => { if (!installEvent) return; installEvent.prompt(); try { await installEvent.userChoice; } catch (e) { /* egal */ } installEvent = null; setCan(false); };
  return { can, install };
}

const daysSince = (isoStr) => (isoStr ? Math.floor((Date.now() - new Date(isoStr).getTime()) / 86400000) : null);
const timeAgo = (d) => {
  if (!d) return '';
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 45) return 'gerade eben';
  if (s < 3600) return `vor ${Math.round(s / 60)} Min.`;
  return d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
};

const SUBJECT_COLORS = ['#0369a1', '#e11d48', '#059669', '#d97706', '#7c3aed', '#0891b2', '#4d7c0f'];
const subjectColor = (subject, all) => SUBJECT_COLORS[Math.max(0, all.indexOf(L.subjectKey(subject))) % SUBJECT_COLORS.length];

/* ---------- App ---------- */

const MAIN_TABS = [
  { id: 'kurse', label: 'Kurse', icon: Layers },
  { id: 'schueler', label: 'Schüler', icon: FolderOpen },
  { id: 'einstellungen', label: 'Einstellungen', short: 'Mehr', icon: Settings },
];
const COURSE_TABS = [
  { id: 'stunde', label: 'Stunde', long: 'Stunden-Bewertung', icon: ClipboardCheck },
  { id: 'notenbuch', label: 'Notenbuch', icon: BookOpen },
  { id: 'notenschluss', label: 'Notenschluss', icon: BarChart3 },
  { id: 'kurs', label: 'Kurs', long: 'Kurs verwalten', icon: SlidersHorizontal },
];
const NAV0 = { main: 'kurse', courseId: null, tab: 'stunde' };
const loadNav = () => { try { const n = JSON.parse(sessionStorage.getItem('notenliste.nav')) || NAV0; return n.main === 'einstufung' ? { ...n, main: 'schueler' } : n; } catch (e) { return NAV0; } };

function App() {
  const [state, setState] = useState(() => L.loadLocal());
  const stateRef = useRef(state);
  stateRef.current = state;
  const [nav, setNav] = useState(loadNav);
  const [viewHalf, setViewHalf] = useState({});
  const [toast, setToast] = useState(null);
  const [fallback, setFallback] = useState(null);
  const [sync, setSync] = useState({ mode: 'connecting', lastSync: null, error: null });
  const [pupilId, setPupilId] = useState(null);
  const [welcome, setWelcome] = useState(() => { try { return !localStorage.getItem('lernkompass.welcome') && !!L.loadLocal().isDemo; } catch (e) { return false; } });
  const closeWelcome = () => { try { localStorage.setItem('lernkompass.welcome', '1'); } catch (e) { /* egal */ } setWelcome(false); };
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const toastTimer = useRef();
  const syncRef = useRef(null);

  const undoRef = useRef(null); // Stand vor der letzten Änderung, für „Rückgängig“
  const notify = useCallback((msg, kind = 'ok') => {
    clearTimeout(toastTimer.current);
    const u = undoRef.current;
    const undo = kind === 'ok' && u && Date.now() - u.at < 1500 ? u.prev : null;
    setToast({ msg, kind, undo, key: Date.now() });
    toastTimer.current = setTimeout(() => setToast(null), undo ? 8000 : 2800);
  }, []);
  const undoLast = () => {
    if (!toast || !toast.undo) return;
    setState(toast.undo);
    undoRef.current = null;
    clearTimeout(toastTimer.current);
    setToast({ msg: 'Rückgängig gemacht', kind: 'info', key: Date.now() });
    toastTimer.current = setTimeout(() => setToast(null), 2000);
  };

  useEffect(() => {
    const s = createSync({ getState: () => stateRef.current, replaceState: (n) => setState(n), onStatus: setSync });
    syncRef.current = s;
    s.start();
  }, []);
  useEffect(() => {
    const t = setTimeout(() => L.saveLocal(state), 250);
    if (syncRef.current) syncRef.current.changed(state);
    return () => clearTimeout(t);
  }, [state]);
  useEffect(() => { try { sessionStorage.setItem('notenliste.nav', JSON.stringify(nav)); } catch (e) { /* egal */ } }, [nav]);

  // Automatisches Backup: einmal pro Woche nach einem erfolgreichen Abgleich eine Kopie in den Drive-Ordner
  const autoBackupRef = useRef(false);
  useEffect(() => {
    if (sync.mode !== 'synced' || autoBackupRef.current) return;
    const s = stateRef.current;
    if (s.isDemo || !s.courses.length || !D.hasValidToken()) return;
    const days = daysSince(s.prefs.lastBackup);
    if (days != null && days < 7) return;
    autoBackupRef.current = true;
    D.writeBackup(JSON.stringify(s)).then(() => {
      setState((x) => ({ ...x, prefs: { ...x.prefs, lastBackup: new Date().toISOString() } }));
      notify('Wöchentliches Backup in Google Drive gespeichert', 'info');
    }).catch(() => { autoBackupRef.current = false; });
  }, [sync.mode, notify]);

  const update = useCallback((fn) => {
    undoRef.current = { prev: stateRef.current, at: Date.now() };
    setState((s) => { const n = structuredClone(s); fn(n); return n; });
  }, []);
  const replaceAll = useCallback((n) => setState(n), []);

  // wird direkt aus Tippen/Runterwischen aufgerufen, damit sich das Google-Fenster öffnen darf
  const doRefresh = useCallback((interactive) => {
    if (!syncRef.current) return;
    setRefreshing(true);
    syncRef.current.refresh(interactive === true).then((ok) => {
      if (ok) notify('Synchronisiert', 'info');
      else if (syncRef.current.status.mode === 'noconfig') notify('Google-Zugang ist noch nicht eingerichtet', 'err');
      else if (syncRef.current.status.mode === 'offline') notify('Keine Verbindung. Änderungen bleiben auf dem Gerät.', 'err');
      else if (syncRef.current.status.error) notify(syncRef.current.status.error, 'err');
    }).finally(() => setRefreshing(false));
  }, [notify]);

  // Pull-to-Refresh: am Seitenanfang nach unten ziehen
  useEffect(() => {
    let y0 = null, dist = 0;
    const start = (e) => { if (window.scrollY <= 0 && !document.querySelector('[role=dialog]')) { y0 = e.touches[0].clientY; dist = 0; } };
    const move = (e) => {
      if (y0 == null) return;
      if (window.scrollY > 0) { y0 = null; setPull(0); return; }
      dist = Math.max(0, e.touches[0].clientY - y0);
      setPull(dist > 6 ? Math.min(110, dist * 0.55) : 0);
    };
    const end = () => { if (y0 != null && dist * 0.55 >= 70) doRefresh(); y0 = null; dist = 0; setPull(0); };
    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', end);
    return () => { window.removeEventListener('touchstart', start); window.removeEventListener('touchmove', move); window.removeEventListener('touchend', end); };
  }, [doRefresh]);

  const tagsById = useMemo(() => Object.fromEntries(state.tags.map((t) => [t.id, t])), [state.tags]);
  const course = nav.courseId ? state.courses.find((c) => c.id === nav.courseId) : null;
  const pupils = useMemo(() => (course ? L.coursePupils(state, course) : []), [state.pupils, course]);
  const offer = (f, d) => offerFile(f, d, setFallback, notify);
  const openCourse = (id) => { const c = stateRef.current.courses.find((x) => x.id === id); setNav({ main: 'kurse', courseId: id, tab: c && c.archived ? 'notenschluss' : 'stunde' }); window.scrollTo(0, 0); };
  const goHome = () => { setNav(NAV0); window.scrollTo(0, 0); };
  const goTab = (t) => { setNav((n) => ({ ...n, tab: t })); window.scrollTo(0, 0); };
  const ctx = { state, update, notify, offer, tagsById, openPupil: setPupilId, replaceAll, sync, doRefresh, syncRef };
  const inCourse = !!course;
  const tabs = inCourse ? COURSE_TABS.filter((t) => !(course.archived && t.id === 'stunde')) : MAIN_TABS;
  const courseTab = inCourse && course.archived && nav.tab === 'stunde' ? 'notenschluss' : nav.tab;
  const activeTab = inCourse ? courseTab : nav.main;
  const setActive = (id) => { if (inCourse) goTab(id); else { setNav({ ...NAV0, main: id }); window.scrollTo(0, 0); } };

  return (
    <div className="min-h-full bg-[var(--bg)] text-slate-800">
      <div className="fixed left-1/2 -translate-x-1/2 z-40 pointer-events-none" style={{ top: `calc(env(safe-area-inset-top,0px) + ${pull - 44}px)`, opacity: pull ? 1 : 0 }} aria-hidden="true">
        <div className="h-10 w-10 rounded-full bg-white shadow-lg border border-slate-200 flex items-center justify-center text-sky-800">
          <RefreshCw size={20} style={{ transform: `rotate(${pull * 3}deg)` }} />
        </div>
      </div>

      <header className="sticky top-[env(safe-area-inset-top,0px)] z-30 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="mx-auto max-w-6xl gutter flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
          {inCourse ? (
            <div className="flex items-center gap-2 mr-auto min-w-0">
              <button className={`${btnGhost} !px-3`} onClick={goHome} aria-label="Zur Kursübersicht"><ChevronLeft size={20} /><span className="hidden sm:inline">Kurse</span></button>
              <div className="min-w-0">
                <div className="font-display font-semibold text-slate-900 leading-tight truncate">{course.name} · {course.subject}</div>
                <div className="text-[11px] text-slate-500 leading-tight">{course.grade ? `Klasse ${course.grade} · ` : ''}{course.schoolYear}{course.archived ? ' · abgeschlossen' : ''}</div>
              </div>
            </div>
          ) : (
            <button className="flex items-center gap-2.5 mr-auto min-w-0 text-left" onClick={goHome}>
              <Logo size={46} />
              <div className="min-w-0">
                <div className="font-display font-semibold text-lg text-slate-900 leading-tight" data-app-name>Lernkompass</div>
              </div>
            </button>
          )}
          <div className="lg:order-last"><SyncBadge sync={sync} refreshing={refreshing} onRefresh={() => doRefresh(sync.mode === 'signedout')} onSetup={() => { setNav({ ...NAV0, main: 'einstellungen' }); window.scrollTo(0, 0); }} /></div>
          <nav className="hidden md:flex gap-1 bg-slate-100 rounded-2xl p-1 w-full lg:w-auto" aria-label="Bereiche">
            {tabs.map((t) => {
              const I = t.icon;
              return (
                <button key={t.id} onClick={() => setActive(t.id)} className={`flex-1 lg:flex-none ${btn} !px-3.5 !rounded-xl text-sm ${activeTab === t.id ? 'bg-white text-sky-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`} aria-current={activeTab === t.id ? 'page' : undefined}>
                  <I size={18} />{t.long || t.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl gutter pt-5 pb-28 md:pb-12">
        {inCourse ? (
          <>
            {course.archived && <div className="mb-4 rounded-2xl bg-slate-100 px-4 py-3 text-sm text-slate-700 flex items-center gap-2"><Archive size={18} className="text-slate-500 shrink-0" />Abgeschlossener Kurs aus dem Schuljahr {course.schoolYear}. Nur zum Ansehen.</div>}
            {courseTab === 'stunde' && <LessonTab {...ctx} course={course} pupils={pupils} goTab={goTab} />}
            {courseTab === 'notenbuch' && <GradebookTab {...ctx} course={course} pupils={pupils} readOnly={course.archived} half={viewHalf[course.id] || L.courseHalf(course)} setHalf={(h) => setViewHalf({ ...viewHalf, [course.id]: h })} />}
            {courseTab === 'notenschluss' && <DashboardTab {...ctx} course={course} pupils={pupils} readOnly={course.archived} half={viewHalf[course.id] || L.courseHalf(course)} setHalf={(h) => setViewHalf({ ...viewHalf, [course.id]: h })} />}
            {courseTab === 'kurs' && <CourseAdminTab {...ctx} course={course} pupils={pupils} goHome={goHome} />}
          </>
        ) : (
          <>
            {nav.main === 'kurse' && <HomeView {...ctx} openCourse={openCourse} goSettings={() => setActive('einstellungen')} />}
            {nav.main === 'schueler' && <PupilsView {...ctx} />}
            {nav.main === 'einstellungen' && <SettingsView {...ctx} />}
          </>
        )}
      </main>

      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)]" aria-label="Bereiche">
        <div className="grid" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0,1fr))` }}>
          {tabs.map((t) => {
            const I = t.icon;
            const on = activeTab === t.id;
            return (
              <button key={t.id} onClick={() => setActive(t.id)} className={`flex flex-col items-center justify-center gap-0.5 min-h-[58px] text-[11px] font-medium ${on ? 'text-sky-800' : 'text-slate-500'}`} aria-current={on ? 'page' : undefined}>
                <I size={22} strokeWidth={on ? 2.4 : 1.8} />{t.short || t.label}
              </button>
            );
          })}
        </div>
      </nav>

      {toast && (
        <div key={toast.key} className="fixed z-[60] left-1/2 -translate-x-1/2 bottom-[calc(76px+env(safe-area-inset-bottom,0px))] md:bottom-8 toast-in w-max max-w-[92vw]">
          <div className={`flex items-center gap-2 rounded-2xl px-4 py-3 shadow-xl text-white font-medium ${toast.kind === 'err' ? 'bg-rose-600' : 'bg-slate-900'}`}>
            {toast.kind === 'err' ? <AlertTriangle size={18} className="shrink-0" /> : <Check size={18} className="text-emerald-400 shrink-0" />}<span>{toast.msg}</span>
            {toast.undo && <button onClick={undoLast} className="ml-2 -my-1 min-h-[40px] px-3 rounded-xl bg-white/15 hover:bg-white/25 font-semibold text-sky-200 flex items-center gap-1.5"><RotateCcw size={16} />Rückgängig</button>}
          </div>
        </div>
      )}

      <Modal open={welcome && state.isDemo && sync.mode !== 'synced'} onClose={closeWelcome} title="Willkommen beim Lernkompass">
        <p className="text-slate-600 mb-4">Wie möchtest du starten? Deine Daten bleiben auf diesem Gerät, bis du dich selbst mit Google anmeldest.</p>
        <div className="grid gap-2">
          <button className={`${btnPrimary} !justify-start !py-3 text-left`} onClick={closeWelcome}><Layers size={18} className="shrink-0" /><span><b>Erst ausprobieren</b><span className="block text-xs font-normal opacity-80">Mit erfundenen Beispieldaten. Später unter Einstellungen leer starten.</span></span></button>
          <button className={`${btnGhost} !justify-start !py-3 text-left`} onClick={() => { replaceAll(L.emptyState()); closeWelcome(); notify('Leer gestartet. Leg jetzt deinen ersten Kurs an.'); }}><Plus size={18} className="shrink-0" /><span><b>Leer starten</b><span className="block text-xs font-normal text-slate-500">Mit deinen eigenen Kursen.</span></span></button>
          <button className={`${btnGhost} !justify-start !py-3 text-left`} onClick={() => { closeWelcome(); doRefresh(true); }}><LogIn size={18} className="shrink-0" /><span><b>Ich nutze den Lernkompass schon</b><span className="block text-xs font-normal text-slate-500">Mit Google anmelden und deine Daten von den anderen Geräten laden.</span></span></button>
        </div>
      </Modal>

      {pupilId && <PupilProfile {...ctx} pid={pupilId} onClose={() => setPupilId(null)} openCourse={(id) => { setPupilId(null); openCourse(id); }} />}

      <Modal open={!!fallback} onClose={() => setFallback(null)} title={fallback ? fallback.filename : ''}
        footer={<div className="flex justify-end"><button className={btnPrimary} onClick={async () => {
          try { await navigator.clipboard.writeText(fallback.data); notify('In die Zwischenablage kopiert'); }
          catch (e) { const ta = document.getElementById('fallback-text'); if (ta) ta.select(); notify('Text markiert: jetzt kopieren'); }
        }}><Copy size={18} />Inhalt kopieren</button></div>}>
        <p className="text-sm text-slate-600 mb-3">Diese Ansicht kann keine Datei speichern. Kopiere den Inhalt und füge ihn in eine leere Datei mit dem Namen <b>{fallback && fallback.filename}</b> ein.</p>
        <textarea id="fallback-text" readOnly className={`${input} font-mono text-xs h-64 py-2`} value={fallback ? fallback.data.replace(/^﻿/, '') : ''} />
      </Modal>
    </div>
  );
}

function SyncBadge({ sync, refreshing, onRefresh, onSetup }) {
  const m = sync.mode;
  const map = {
    synced: { icon: Cloud, text: sync.pending ? 'Änderungen warten …' : `Synchron · ${timeAgo(sync.lastSync)}`, cls: 'text-slate-400', quiet: !sync.pending },
    syncing: { icon: Loader2, text: 'Gleicht ab …', cls: 'text-slate-400', spin: true, quiet: true },
    starting: { icon: Loader2, text: 'Startet …', cls: 'text-slate-400', spin: true, quiet: true },
    expired: { icon: RefreshCw, text: sync.pending ? 'Nicht abgeglichen · tippen' : 'Tippen zum Abgleichen', cls: 'text-amber-700' },
    offline: { icon: CloudOff, text: 'Offline, lokal gespeichert', cls: 'text-slate-400', quiet: true },
    error: { icon: CloudOff, text: sync.error || 'Abgleich fehlgeschlagen', cls: 'text-amber-700' },
    signedout: { icon: LogIn, text: 'Mit Google anmelden', cls: 'text-sky-800' },
    noconfig: { icon: Smartphone, text: 'Nur dieses Gerät', cls: 'text-slate-400', quiet: true },
    locked: { icon: Lock, text: 'Passwort nötig', cls: 'text-amber-700' },
  }[m] || { icon: Cloud, text: '', cls: '' };
  const I = refreshing ? Loader2 : map.icon;
  return (
    <button onClick={m === 'noconfig' || m === 'locked' ? onSetup : onRefresh} className={`flex items-center gap-1.5 min-h-[44px] ${map.quiet ? 'w-11 justify-center' : 'px-3'} rounded-xl text-xs font-medium hover:bg-slate-100 ${map.cls}`} title={`${map.text} · Tippen zum Abgleichen`} aria-label={map.text}>
      <I size={map.quiet ? 18 : 16} className={refreshing || map.spin ? 'animate-spin' : ''} />
      {!map.quiet && <span className="max-w-[180px] truncate">{map.text}</span>}
    </button>
  );
}

/* ---------- Startseite: Kursübersicht ---------- */

function HomeView({ state, update, notify, tagsById, openCourse, goSettings, sync, doRefresh, syncRef }) {
  const [creating, setCreating] = useState(false);
  const [showArchive, setShowArchive] = useState(false);
  const [menuId, setMenuId] = useState(null);
  const [planOpen, setPlanOpen] = useState(false);
  const menuCourse = menuId ? state.courses.find((c) => c.id === menuId) : null;
  const active = state.courses.filter((c) => !c.archived).sort(L.compareCourses);
  const archived = state.courses.filter((c) => c.archived).sort(L.compareCourses);
  const byYear = {};
  archived.forEach((c) => { (byYear[c.schoolYear] = byYear[c.schoolYear] || []).push(c); });
  const allSubjects = [...new Set(state.courses.map((c) => L.subjectKey(c.subject)))];
  const backupDays = daysSince(state.prefs.lastBackup);

  const create = (f, { fromCourse, list }) => {
    const c = L.newCourse({ ...f, studentIds: [] });
    update((s) => {
      const src = fromCourse ? s.courses.find((x) => x.id === fromCourse) : null;
      const nc = { ...c, studentIds: src ? [...src.studentIds] : [] };
      s.courses.unshift(nc);
      if (list.trim()) addNamesToCourse(s, nc, list.split(/\r?\n|;|\t/));
    });
    setCreating(false);
    notify(`Kurs ${f.name} ${f.subject} angelegt`);
    setTimeout(() => openCourse(c.id), 0);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">Meine Kurse</h1>
          <p className="text-slate-500 text-sm">Schuljahr {L.currentSchoolYear()} · Kurs antippen zum Öffnen, <MoreHorizontal size={16} className="inline -mt-0.5" /> zum Ändern oder Löschen.</p>
        </div>
        <button className={btnPrimary} onClick={() => setCreating(true)}><Plus size={18} />Neuer Kurs</button>
      </div>

      <TodayCard state={state} openCourse={openCourse} onPlan={() => setPlanOpen(true)} allSubjects={allSubjects} />

      {sync.mode === 'locked' && (
        <div className="rounded-2xl bg-white border border-amber-200 px-4 py-3 text-sm text-slate-700">
          <div className="flex items-center gap-2 mb-2"><Lock size={18} className="text-amber-700" /><span className="font-semibold">Deine Daten in Google Drive sind verschlüsselt.</span></div>
          <p className="mb-2">Gib auf diesem Gerät einmal dein Passwort ein, dann läuft der Abgleich weiter.</p>
          <UnlockForm syncRef={syncRef} notify={notify} />
        </div>
      )}
      {sync.mode === 'signedout' && (
        <div className="rounded-2xl bg-white border border-sky-200 px-4 py-3 text-sm text-slate-700 flex flex-wrap items-center gap-3">
          <Cloud size={20} className="text-sky-700" />
          <span className="flex-1 min-w-[200px]">Melde dich einmal mit Google an. Dann gleicht die App deine Daten über Google Drive zwischen Mac, iPad und Handy ab.</span>
          <button className={btnPrimary} onClick={() => doRefresh(true)}><LogIn size={18} />Mit Google anmelden</button>
        </div>
      )}
      {state.isDemo && (
        <div className="rounded-2xl bg-sky-50 border border-sky-100 px-4 py-3 text-sm text-sky-900 flex flex-wrap items-center gap-2">
          <span className="flex-1 min-w-[200px]">Du siehst Demodaten: die 7b mit Akten aus Klasse 5 und 6 und dem abgeschlossenen Kurs 6b. Unter Einstellungen startest du leer mit deinen eigenen Kursen.</span>
          <button className={btnGhost} onClick={goSettings}>Zu den Einstellungen</button>
        </div>
      )}
      {!state.isDemo && sync.mode !== 'synced' && (backupDays == null || backupDays >= 30) && state.courses.length > 0 && (
        <div className="rounded-2xl bg-amber-50 border border-amber-100 px-4 py-3 text-sm text-amber-900 flex flex-wrap items-center gap-2">
          <HardDrive size={18} /><span className="flex-1 min-w-[200px]">{backupDays == null ? 'Noch kein Backup gesichert.' : `Letztes Backup vor ${backupDays} Tagen.`} Ein Backup in Google Drive ist ein Knopfdruck.</span>
          <button className={btnGhost} onClick={goSettings}>Backup sichern</button>
        </div>
      )}

      {active.length === 0 && (
        <div className={`${card} p-5 text-center text-slate-600`}>
          <p className="font-semibold text-slate-800 mb-1">Keine laufenden Kurse</p>
          <p className="text-sm mb-3">Leg mit „Neuer Kurs“ einen Kurs an.{archived.length > 0 ? ' Deine abgeschlossenen Kurse findest du unten unter „Frühere Schuljahre“.' : ''}</p>
          <button className={btnPrimary} onClick={() => setCreating(true)}><Plus size={18} />Neuer Kurs</button>
        </div>
      )}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {active.map((c) => <CourseCard key={c.id} c={c} tagsById={tagsById} color={subjectColor(c.subject, allSubjects)} onOpen={() => openCourse(c.id)} onMenu={() => setMenuId(c.id)} state={state} />)}
      </div>

      {archived.length > 0 && (
        <section>
          <button className="flex items-center gap-2 min-h-[44px] font-display text-lg font-semibold text-slate-800" onClick={() => setShowArchive(!showArchive)} aria-expanded={showArchive}>
            <Archive size={18} className="text-slate-400" />Frühere Schuljahre <span className="text-slate-400 font-normal tabular-nums">({archived.length})</span>
            <ChevronDown size={18} className={`transition ${showArchive ? 'rotate-180' : ''}`} />
          </button>
          <p className="text-sm text-slate-500 -mt-1">Abgeschlossene Kurse zum Nachschauen. Aufklappen und Kurs antippen. Die Noten stehen auch in den Schülerakten.</p>
          {(showArchive || active.length === 0) && Object.keys(byYear).sort().reverse().map((y) => (
            <div key={y} className="mt-2">
              <div className={label}>Schuljahr {y}</div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {byYear[y].map((c) => <CourseCard key={c.id} c={c} tagsById={tagsById} color={subjectColor(c.subject, allSubjects)} onOpen={() => openCourse(c.id)} onMenu={() => setMenuId(c.id)} archived />)}
              </div>
            </div>
          ))}
        </section>
      )}

      {planOpen && <PlanModal state={state} update={update} notify={notify} onClose={() => setPlanOpen(false)} />}
      {menuCourse && <CourseMenu state={state} update={update} notify={notify} course={menuCourse} tagsById={tagsById} onClose={() => setMenuId(null)} onOpen={() => openCourse(menuCourse.id)} />}

      <Modal open={creating} onClose={() => setCreating(false)} title="Neuer Kurs">
        {creating && <CourseForm isNew state={state} initial={{ id: null, name: '', subject: '', grade: null, schoolYear: L.currentSchoolYear() }} onCancel={() => setCreating(false)} onSave={create} />}
      </Modal>
    </div>
  );
}

function TodayCard({ state, openCourse, onPlan, allSubjects }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t); }, []);
  const active = state.courses.filter((c) => !c.archived);
  if (!active.length) return null;
  const hasPlan = active.some((c) => (c.schedule || []).length);
  const day = now.getDay();
  if (!hasPlan) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3 text-sm text-slate-600 flex flex-wrap items-center gap-3">
        <CalendarClock size={20} className="text-sky-700" />
        <span className="flex-1 min-w-[200px]">Tipp: Trag deinen Stundenplan ein. Dann steht hier jeden Tag, welcher Kurs gerade dran ist.</span>
        <button className={btnGhost} onClick={onPlan}>Stundenplan eintragen</button>
      </div>
    );
  }
  if (day === 0 || day === 6) return null;
  const list = L.todaysLessons(state, now);
  return (
    <section className={`${card} p-4`}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <h2 className="font-display text-lg font-semibold flex items-center gap-2"><CalendarClock size={20} className="text-sky-700" />Heute, {L.WEEKDAYS_LONG[day]}</h2>
        <button className="text-sm text-sky-800 font-medium min-h-[44px] px-2 rounded-lg hover:bg-sky-50" onClick={onPlan}>Stundenplan</button>
      </div>
      {list.length === 0 ? <p className="text-sm text-slate-500">Heute hast du laut Stundenplan keinen Unterricht in deinen Kursen.</p> : (
        <ul className="divide-y divide-slate-100">
          {list.map((x, i) => (
            <li key={i} className={`flex items-center gap-3 py-2 ${x.past ? 'opacity-50' : ''}`}>
              <span className="w-12 tabular-nums font-semibold text-slate-700">{x.time}</span>
              <span className="h-9 min-w-[40px] px-2 rounded-xl flex items-center justify-center font-display font-bold text-white text-sm" style={{ background: subjectColor(x.course.subject, allSubjects) }}>{x.course.name}</span>
              <span className="flex-1 min-w-0 truncate">{x.course.subject}
                {x.now && <span className="ml-2 rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-xs font-semibold">jetzt</span>}
                {x.next && <span className="ml-2 rounded-full bg-sky-100 text-sky-800 px-2 py-0.5 text-xs font-semibold">als Nächstes</span>}
              </span>
              <button className={x.now || x.next ? btnPrimary : btnGhost} onClick={() => openCourse(x.course.id)}><ClipboardCheck size={18} /><span className="hidden sm:inline">Stunde bewerten</span><span className="sm:hidden">Bewerten</span></button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CourseCard(props) {
  return (
    <div className="relative">
      <CourseCardBody {...props} />
      <button onClick={props.onMenu} className="absolute top-2 right-2 h-11 w-11 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800" aria-label={`Optionen für ${props.c.name} ${props.c.subject}`}>
        <MoreHorizontal size={22} />
      </button>
    </div>
  );
}

const KIND_ORDER = { ka: 0, quartal: 1, schnitt: 2, zeugnis: 2 };

function CardAlerts({ c, state, archived }) {
  if (archived || !state) return null;
  const { weak, absent } = L.courseAlerts(state, c);
  // Erinnerung an die Zeugnisse: Ende Januar Halbjahreszeugnis, im Juni/Juli Schuljahresende
  const now = new Date(); const m = now.getMonth() + 1;
  const fin = c.finalized || {}; const d = now.getDate();
  const q = L.hasQuarters(c) && ((((m === 10 && d >= 20) || m === 11) && !fin.q1 && !fin[1]) || (((m === 3 && d >= 10) || m === 4) && fin[1] && !fin.q2));
  const due = c.studentIds.length > 0 && (q ? 'Quartalskonferenz: Quartalsnoten im Kurs unter „Kurs verwalten“ speichern'
    : (m === 1 || (m === 2 && d <= 15)) && !fin[1] ? 'Halbjahreszeugnis steht an: im Kurs unter „Kurs verwalten“'
    : (m === 6 || m === 7) ? 'Schuljahresende: im Kurs unter „Kurs verwalten“ das Schuljahr abschließen' : '');
  if (!weak.length && !absent.length && !due) return null;
  const names = (l) => (l.length <= 2 ? l.map((p) => p.name).join(' und ') : `${l.length} Schüler`);
  return (
    <div className="-mr-10 rounded-xl bg-amber-50 text-amber-900 text-xs px-2.5 py-1.5 space-y-0.5">
      {due && <div className="flex gap-1.5 text-sky-900"><CalendarClock size={14} className="shrink-0 mt-px" />{due}</div>}
      {weak.length > 0 && <div className="flex gap-1.5"><AlertTriangle size={14} className="shrink-0 mt-px" />{names(weak)}: 3 Stunden in Folge „-“ oder schwächer</div>}
      {absent.length > 0 && <div className="flex gap-1.5"><AlertTriangle size={14} className="shrink-0 mt-px" />{names(absent)}: oft gefehlt (3 der letzten 5 Stunden)</div>}
    </div>
  );
}

function CourseCardBody({ c, tagsById, color, onOpen, archived, state }) {
  const last = c.lessons.reduce((m, l) => (l.date > m ? l.date : m), '');
  const avg = useMemo(() => {
    const vals = c.studentIds.map((id) => L.computeStudent(id, c, tagsById).total).filter((v) => v != null);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  }, [c, tagsById]);
  return (
    <button onClick={onOpen} className={`w-full text-left ${card} p-4 pr-14 min-h-[150px] flex flex-col gap-3 hover:border-sky-300 hover:shadow-md active:scale-[.99] transition ${archived ? 'opacity-80' : ''}`}>
      <div className="flex items-start gap-3">
        <span className="h-12 min-w-[48px] px-2 rounded-2xl flex items-center justify-center font-display font-bold text-lg text-white" style={{ background: color }}>{c.name}</span>
        <div className="min-w-0 flex-1">
          <div className="font-display text-lg font-semibold text-slate-900 truncate">{c.subject || 'Ohne Fach'}</div>
          <div className="text-xs text-slate-500">{c.grade ? `Klasse ${c.grade} · ` : ''}{c.schoolYear}</div>
        </div>
        {c.draft && !archived && <span className="rounded-full bg-sky-100 text-sky-800 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap">Stunde offen</span>}
      </div>
      <CardAlerts c={c} state={state} archived={archived} />
      <div className="-mr-10 mt-auto grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-slate-50 py-1.5"><div className="font-semibold tabular-nums">{c.studentIds.length}</div><div className="text-[11px] text-slate-500">Schüler</div></div>
        <div className="rounded-xl bg-slate-50 py-1.5"><div className="font-semibold tabular-nums">{c.lessons.length}</div><div className="text-[11px] text-slate-500">{last ? `zuletzt ${L.fmtDateShort(last)}` : 'Stunden'}</div></div>
        <div className="rounded-xl bg-slate-50 py-1.5"><div className={`font-semibold tabular-nums ${gradeTone(avg)}`}>{L.fmtNum(avg)}</div><div className="text-[11px] text-slate-500">Kursschnitt</div></div>
      </div>
    </button>
  );
}

/* ---------- Schüler: Akten und E/G-Einstufung ---------- */

function PupilsView(props) {
  const hasMath = props.state.courses.some((c) => L.subjectKey(c.subject) === 'mathematik');
  const [view, setView] = useState('akten');
  return (
    <div className="space-y-5">
      {hasMath && <Segmented value={view} onChange={setView} options={[['akten', 'Schülerakten'], ['eg', 'E/G-Kurszuweisung']]} />}
      {view === 'eg' && hasMath ? <EGView {...props} /> : <PupilFiles {...props} />}
    </div>
  );
}

function PupilFiles({ state, openPupil }) {
  const [q, setQ] = useState('');
  const list = L.sortByName(state.pupils).filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const searching = q.trim() !== '';
  const isCurrent = (p) => state.courses.some((c) => !c.archived && c.studentIds.includes(p.id));
  const current = list.filter(isCurrent);
  const former = list.filter((p) => !isCurrent(p));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-semibold text-slate-900">Schülerakten</h1>
        <p className="text-slate-500 text-sm">Jedes Kind hat eine Akte über alle Schuljahre: Zeugnisnoten, Klassenarbeiten und aktuelle Kurse.</p>
      </div>
      <div className="relative max-w-md">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input id="pupil-search" className={`${input} pl-10`} placeholder="Name suchen" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {state.pupils.length === 0 ? <EmptyState icon={<FolderOpen />} title="Noch keine Schüler" text="Schülerakten entstehen automatisch, wenn du Schüler einem Kurs hinzufügst." /> : (
        <>
          <PupilRows state={state} list={current} openPupil={openPupil} empty={searching ? 'Kein Treffer bei den aktuellen Schülern.' : 'Gerade ist kein Schüler in einem laufenden Kurs.'} />
          {former.length > 0 && (
            <details className="group" open={searching}>
              <summary className="cursor-pointer list-none flex items-center gap-2 min-h-[44px] font-display text-lg font-semibold text-slate-800">
                <ChevronDown size={18} className="text-slate-400 transition-transform group-open:rotate-180" />Ehemalige Schüler ({former.length})
              </summary>
              <p className="text-sm text-slate-500 mb-2">Schüler ohne laufenden Kurs, zum Beispiel nach Klasse 10. Ihre Akten bleiben vollständig erhalten. In der Akte kannst du den Schülerbogen als PDF sichern.</p>
              <PupilRows state={state} list={former} openPupil={openPupil} former />
            </details>
          )}
        </>
      )}
    </div>
  );
}

function PupilRows({ state, list, openPupil, former, empty }) {
  return (
    <ul className={`${card} divide-y divide-slate-100`}>
      {list.map((p) => {
        const mine = state.courses.filter((c) => c.studentIds.includes(p.id));
        const cs = former ? mine.slice().sort((a, b) => (a.schoolYear < b.schoolYear ? 1 : -1)).slice(0, 1) : mine.filter((c) => !c.archived);
        const h = state.history[p.id] || [];
        return (
          <li key={p.id}>
            <button onClick={() => openPupil(p.id)} className="w-full text-left px-4 py-3 flex flex-wrap items-center gap-3 hover:bg-sky-50/60 min-h-[56px]">
              <span className={`font-semibold flex-1 min-w-[140px] ${former ? 'text-slate-600' : 'text-slate-800'}`}>{p.name}</span>
              <span className="flex flex-wrap gap-1">{cs.map((c) => <span key={c.id} className={`rounded-full px-2 py-0.5 text-xs border ${former ? 'bg-slate-50 text-slate-600 border-slate-200' : 'bg-sky-50 text-sky-800 border-sky-100'}`}>{former ? `zuletzt ${c.name} ${c.subject} (${c.schoolYear})` : `${c.name} ${c.subject}`}</span>)}</span>
              <span className="text-xs text-slate-500 tabular-nums">{h.filter((e) => e.kind === 'zeugnis').length} Zeugnisnoten · {h.filter((e) => e.kind === 'ka').length} KAs</span>
            </button>
          </li>
        );
      })}
      {list.length === 0 && <li className="px-4 py-3 text-slate-500 text-sm">{empty || 'Kein Treffer.'}</li>}
    </ul>
  );
}

// Notenentwicklung: je Fach eine Linie durch die Zeugnisnoten, gestrichelt weiter zum aktuellen Schnitt
function DevChart({ entries, live, subjects }) {
  const zAll = entries.filter((e) => e.kind === 'zeugnis' && e.grade && e.value != null);
  const lAll = live.filter((l) => l.grade);
  const pts = [...zAll, ...lAll];
  if (!pts.length) return null;
  const pk = (e) => Number(e.grade) * 2 + (Number(e.half) === 2 ? 1 : 0);
  const kMin = Math.min(...pts.map(pk)), kMax = Math.max(kMin + 1, ...pts.map(pk));
  const periods = [];
  for (let k = kMin; k <= kMax; k++) periods.push([Math.floor(k / 2), (k % 2) + 1]);
  const W = 640, H = 230, padL = 30, padR = 24, padT = 22, padB = 34;
  const x = (e) => padL + ((pk(e) - kMin + 0.5) / periods.length) * (W - padL - padR);
  const y = (v) => padT + ((v - 1) / 5) * (H - padT - padB);
  const keys = [...new Set(pts.map((e) => L.subjectKey(e.subject)))];
  const colOf = (k) => SUBJECT_COLORS[Math.max(0, subjects.indexOf(k)) % SUBJECT_COLORS.length];
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Notenentwicklung über die Halbjahre">
        {[1, 2, 3, 4, 5, 6].map((v) => (
          <g key={v}>
            <line x1={padL} x2={W - padR} y1={y(v)} y2={y(v)} stroke={v === 4 ? '#cbd5e1' : '#eef2f6'} strokeWidth="1" strokeDasharray={v === 4 ? '4 4' : undefined} />
            <text x={padL - 10} y={y(v) + 4} textAnchor="end" fontSize="12" fill="#94a3b8">{v}</text>
          </g>
        ))}
        {periods.map(([g, h], i) => (
          <g key={`${g}${h}`}>
            {h === 1 && i > 0 && <line x1={x({ grade: g, half: 1 }) - (W - padL - padR) / periods.length / 2} x2={x({ grade: g, half: 1 }) - (W - padL - padR) / periods.length / 2} y1={padT - 6} y2={H - padB + 4} stroke="#eef2f6" />}
            <text x={x({ grade: g, half: h })} y={H - 12} textAnchor="middle" fontSize="12" fill="#64748b">{g}.{h}</text>
          </g>
        ))}
        {keys.map((k) => {
          const col = colOf(k);
          const z = zAll.filter((e) => L.subjectKey(e.subject) === k).sort((a, b) => pk(a) - pk(b));
          const lv = lAll.filter((l) => L.subjectKey(l.subject) === k).sort((a, b) => pk(a) - pk(b));
          const last = z[z.length - 1];
          return (
            <g key={k}>
              {z.length > 1 && <polyline points={z.map((e) => `${x(e)},${y(e.value)}`).join(' ')} fill="none" stroke={col} strokeWidth="2.5" strokeLinejoin="round" />}
              {last && lv.map((l, i) => <line key={'d' + i} x1={x(last)} y1={y(last.value)} x2={x(l)} y2={y(l.value)} stroke={col} strokeWidth="2" strokeDasharray="5 5" />)}
              {z.map((e, i) => (
                <g key={i}>
                  <circle cx={x(e)} cy={y(e.value)} r="6" fill="#fff" stroke={col} strokeWidth="2.5"><title>Zeugnis {L.periodLabel(e)}: {L.fmtGrade(e.value)}</title></circle>
                  <text x={x(e)} y={y(e.value) - 11} textAnchor="middle" fontSize="12" fontWeight="600" fill="#334155">{L.fmtGrade(e.value)}</text>
                </g>
              ))}
              {lv.map((l, i) => (
                <g key={'l' + i}>
                  <circle cx={x(l)} cy={y(l.value)} r="6" fill={col}><title>aktuell {L.fmtNum(l.value)}</title></circle>
                  <text x={x(l)} y={y(l.value) - 11} textAnchor="middle" fontSize="12" fontWeight="600" fill="#334155">{L.fmtNum(l.value, 1)}</text>
                </g>
              ))}
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 mt-1">
        {keys.length > 1 && keys.map((k) => <span key={k} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: colOf(k) }} />{k.charAt(0).toUpperCase() + k.slice(1)}</span>)}
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-slate-500 bg-white" />Zeugnisnote</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-slate-500" />aktueller Schnitt (noch kein Zeugnis)</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-4 border-t border-dashed border-slate-400" />Grenze 4</span>
      </div>
    </div>
  );
}

// Druckansicht: ein Schülerbogen auf A4 (über „Drucken“ auch als PDF speicherbar)
function PupilSheet({ state, pupil, hist, live, activeCourses, allSubjects, tagsById }) {
  const trendTxt = { up: 'wird besser', flat: 'gleichbleibend', down: 'lässt nach' };
  const bySubject = {};
  hist.forEach((e) => { (bySubject[e.subject || '–'] = bySubject[e.subject || '–'] || []).push(e); });
  return (
    <div className="print-sheet">
      <div className="flex items-center gap-3 border-b border-slate-300 pb-3 mb-4">
        <img src="icons/logo.png" alt="" style={{ width: 48, height: 48 }} />
        <div className="flex-1"><div className="text-xl font-semibold">Schülerbogen: {pupil.name}</div><div className="text-sm text-slate-600">Lernkompass · Stand {L.fmtDate(L.todayISO())}</div></div>
      </div>
      {activeCourses.map((c) => {
        const r = L.computeStudent(pupil.id, c, tagsById);
        return (
          <div key={c.id} className="no-break mb-4">
            <div className="font-semibold text-base mb-1">{c.name} {c.subject} {c.grade ? `· Klasse ${c.grade}` : ''} · {c.schoolYear}</div>
            <table className="w-full text-sm border border-slate-300 border-collapse">
              <tbody>
                <tr className="border-b border-slate-200"><td className="p-1.5 w-1/2">Bewertete Stunden / gefehlt</td><td className="p-1.5">{r.lessonCount} / {r.missing}</td></tr>
                <tr className="border-b border-slate-200"><td className="p-1.5">Sonstige Mitarbeit (SoMi)</td><td className="p-1.5">{L.fmtNum(r.somi)}</td></tr>
                <tr className="border-b border-slate-200"><td className="p-1.5">Klassenarbeiten</td><td className="p-1.5">{L.fmtNum(r.kaAvg)}</td></tr>
                <tr className="border-b border-slate-200"><td className="p-1.5 font-semibold">Gesamtschnitt</td><td className="p-1.5 font-semibold">{L.fmtNum(r.total)}{r.report ? ` (Zeugnis-Vorschlag ${L.fmtGrade(r.report)})` : ''}</td></tr>
                <tr className="border-b border-slate-200"><td className="p-1.5">Tendenz</td><td className="p-1.5">{r.trend ? trendTxt[r.trend] : '–'}{r.risk ? ' · gefährdet' : ''}</td></tr>
                <tr><td className="p-1.5 align-top">Beobachtungen</td><td className="p-1.5">{r.tagList.length ? r.tagList.map((t) => `${t.tag.label} (${t.n}×)`).join(', ') : '–'}</td></tr>
              </tbody>
            </table>
          </div>
        );
      })}
      {hist.length + live.length > 0 && (
        <div className="no-break mb-4">
          <div className="font-semibold text-base mb-1">Entwicklung über die Halbjahre</div>
          <DevChart entries={hist} live={live} subjects={allSubjects} />
        </div>
      )}
      {Object.entries(bySubject).map(([subject, list]) => (
        <div key={subject} className="no-break mb-4">
          <div className="font-semibold text-base mb-1">{subject}: Zeugnisse und Klassenarbeiten</div>
          <table className="w-full text-sm border border-slate-300 border-collapse">
            <thead><tr className="bg-slate-100 text-left"><th className="p-1.5">Halbjahr</th><th className="p-1.5">Schuljahr</th><th className="p-1.5">Art</th><th className="p-1.5 text-right">Note</th></tr></thead>
            <tbody>
              {[...list].sort((a, b) => L.periodKey(a) - L.periodKey(b)).map((e) => (
                <tr key={e.id} className="border-t border-slate-200"><td className="p-1.5">{L.periodLabel(e)}</td><td className="p-1.5">{e.schoolYear}</td><td className="p-1.5">{e.kind === 'zeugnis' ? 'Zeugnis' : e.kind === 'quartal' ? 'Quartalsnote' : e.title || 'Klassenarbeit'}</td><td className="p-1.5 text-right font-semibold">{L.fmtGrade(e.value)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

function PupilProfile({ state, update, notify, tagsById, pid, onClose, openCourse }) {
  const pupil = state.pupils.find((p) => p.id === pid);
  const [form, setForm] = useState(null);
  const [rename, setRename] = useState(null);
  if (!pupil) return null;
  const hist = state.history[pid] || [];
  const courses = state.courses.filter((c) => c.studentIds.includes(pid));
  const activeCourses = courses.filter((c) => !c.archived);
  const live = activeCourses
    .map((c) => ({ course: c, subject: c.subject, grade: c.grade, half: L.courseHalf(c), value: L.computeStudent(pid, c, tagsById).total }))
    .filter((l) => l.value != null && l.grade && !hist.some((e) => e.kind === 'zeugnis' && e.courseId === l.course.id && e.half === l.half));
  const allSubjects = [...new Set([...state.courses.map((c) => L.subjectKey(c.subject)), ...hist.map((e) => L.subjectKey(e.subject))])];
  // Laufendes Schuljahr: Klassenarbeiten stehen erst nach dem Halbjahreszeugnis in der Akte, deshalb hier schon anzeigen
  const doneExam = new Set(hist.filter((e) => e.examId).map((e) => e.examId));
  const liveRows = activeCourses.flatMap((c) => [
    ...(c.exams || []).filter((x) => x.type === 'KA' && x.grades && x.grades[pid] != null && !doneExam.has(x.id))
      .map((x) => ({ id: 'live_' + x.id, kind: 'ka', live: true, subject: c.subject, grade: c.grade, half: L.itemHalf(x), schoolYear: c.schoolYear, title: x.title, value: x.grades[pid], date: x.date })),
    ...live.filter((l) => l.course.id === c.id).map((l) => ({ id: 'live_avg_' + c.id, kind: 'schnitt', live: true, subject: c.subject, grade: c.grade, half: l.half, schoolYear: c.schoolYear, value: l.value })),
  ]);
  const bySubject = {};
  [...hist, ...liveRows].forEach((e) => { (bySubject[e.subject || '–'] = bySubject[e.subject || '–'] || []).push(e); });

  const [printing, setPrinting] = useState(false);
  const printSheet = () => {
    setPrinting(true);
    const done = () => { setPrinting(false); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => window.print(), 150);
  };
  const saveEntry = (f) => {
    update((s) => {
      const list = (s.history[pid] = s.history[pid] || []);
      const entry = { ...f, id: f.id || `${pid}_m${L.uid()}` };
      const i = list.findIndex((e) => e.id === entry.id);
      if (i >= 0) list[i] = entry; else list.push(entry);
    });
    setForm(null);
    notify('Eintrag gespeichert');
  };

  return (
    <Modal open onClose={onClose} wide title={<span className="flex items-center gap-2"><FolderOpen size={20} className="text-slate-400" />Schülerakte {pupil.name}</span>}
      footer={<div className="flex flex-wrap gap-2 justify-between">
        <span className="flex flex-wrap gap-2">
          <button className={btnGhost} onClick={() => setRename(pupil.name)}><Pencil size={16} />Umbenennen</button>
          <button className={btnGhost} onClick={printSheet}><Printer size={16} />Schülerbogen (PDF)</button>
        </span>
        <button className={btnPrimary} onClick={() => setForm({ kind: 'zeugnis', subject: activeCourses[0]?.subject || 'Mathematik', grade: 5, half: 2, schoolYear: L.shiftSchoolYear(L.currentSchoolYear(), -2), value: 3, title: '' })}><Plus size={18} />Altdaten nachtragen</button>
      </div>}>
      {rename != null && (
        <form className="flex gap-2 mb-4" onSubmit={(e) => { e.preventDefault(); if (rename.trim()) update((s) => { s.pupils.find((p) => p.id === pid).name = rename.trim(); }); setRename(null); }}>
          <input aria-label="Name" className={`${input} flex-1`} value={rename} onChange={(e) => setRename(e.target.value)} autoFocus />
          <button className={btnPrimary} type="submit" aria-label="Speichern"><Check size={18} /></button>
          <button className={btnGhost} type="button" onClick={() => setRename(null)} aria-label="Abbrechen"><X size={18} /></button>
        </form>
      )}
      {activeCourses.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-4">
          {activeCourses.map((c) => {
            const r = L.computeStudent(pid, c, tagsById);
            return (
              <button key={c.id} onClick={() => openCourse(c.id)} className="rounded-xl bg-slate-50 hover:bg-sky-50 px-3 py-2 text-left">
                <div className="text-[11px] uppercase tracking-wider text-slate-500">{c.name} {c.subject} · aktuell</div>
                <div className={`font-display text-lg font-semibold tabular-nums ${gradeTone(r.total)}`}>{L.fmtNum(r.total)} <span className="text-sm text-slate-500 font-normal">→ {r.report == null ? '–' : L.fmtGrade(r.report)}</span></div>
              </button>
            );
          })}
        </div>
      )}
      {hist.length + live.length > 0 ? (
        <>
          <div className={label}>Entwicklung über die Halbjahre</div>
          <DevChart entries={hist} live={live} subjects={allSubjects} />
        </>
      ) : <p className="text-sm text-slate-500 mb-3">Noch keine Zeugnis- oder KA-Noten in der Akte. Sie kommen beim Halbjahreszeugnis und beim Schuljahresabschluss dazu (im Kurs unter „Kurs verwalten“) oder über „Altdaten nachtragen“.</p>}

      {form && <EntryForm initial={form} onSave={saveEntry} onCancel={() => setForm(null)} />}
      {printing && createPortal(<PupilSheet state={state} pupil={pupil} hist={hist} live={live} activeCourses={activeCourses} allSubjects={allSubjects} tagsById={tagsById} />, document.body)}

      {Object.entries(bySubject).map(([subject, list]) => {
        const sorted = [...list].sort((a, b) => L.periodKey(a) - L.periodKey(b) || (a.kind === b.kind ? String(a.date || '').localeCompare(String(b.date || '')) : (KIND_ORDER[a.kind] ?? 1) - (KIND_ORDER[b.kind] ?? 1)));
        return (
          <div key={subject} className="mt-5">
            <div className="flex items-center gap-2 mb-2"><span className="h-3 w-3 rounded-full" style={{ background: subjectColor(subject, allSubjects) }} /><span className="font-display font-semibold">{subject}</span></div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs uppercase tracking-wider text-slate-500"><th className="py-1.5 pr-3">Halbjahr</th><th className="py-1.5 pr-3">Schuljahr</th><th className="py-1.5 pr-3">Art</th><th className="py-1.5 pr-3 text-right">Note</th><th /></tr></thead>
                <tbody>
                  {sorted.map((e) => (
                    <tr key={e.id} className={`border-t border-slate-100 ${e.kind === 'zeugnis' ? 'bg-sky-50/50' : ''}`}>
                      <td className="py-1.5 pr-3 tabular-nums font-medium">{L.periodLabel(e)}</td>
                      <td className="py-1.5 pr-3 text-slate-500 tabular-nums">{e.schoolYear}</td>
                      <td className="py-1.5 pr-3">{e.kind === 'zeugnis' ? <b>Zeugnis</b> : e.kind === 'quartal' ? <span className="text-slate-700 italic">Quartalsnote</span> : e.kind === 'schnitt' ? <span className="text-slate-500 italic">Aktueller Schnitt (noch kein Zeugnis)</span> : <span className="text-slate-700">{e.title || 'Klassenarbeit'}</span>}{e.live && e.kind === 'ka' && <span className="ml-2 rounded-full bg-slate-100 text-slate-500 px-2 py-0.5 text-[11px]">läuft</span>}</td>
                      <td className={`py-1.5 pr-3 text-right tabular-nums font-semibold ${gradeTone(e.value)}`}>{e.kind === 'schnitt' ? L.fmtNum(e.value) : L.fmtGrade(e.value)}</td>
                      <td className="py-1 text-right whitespace-nowrap">{e.live ? <span className="inline-flex h-9 items-center text-[11px] text-slate-400">im Kurs</span> : <>
                        <button className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-slate-400 hover:bg-slate-100" onClick={() => setForm(e)} aria-label="Bearbeiten"><Pencil size={15} /></button>
                        <ActionButton className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-slate-400 hover:bg-rose-50 hover:text-rose-600" icon={<Trash2 size={15} />} onConfirm={() => { update((s) => { s.history[pid] = (s.history[pid] || []).filter((x) => x.id !== e.id); }); notify('Eintrag gelöscht'); }}><span className="sr-only">Löschen</span></ActionButton>
                      </>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
      {courses.length > 0 && <p className="mt-5 text-xs text-slate-500">Kurse: {courses.map((c) => `${c.name} ${c.subject} (${c.schoolYear}${c.archived ? ', abgeschlossen' : ''})`).join(' · ')}</p>}
      <details className="mt-5 pt-4 border-t border-slate-100 text-sm">
        <summary className="cursor-pointer text-slate-500 min-h-[36px]">Akte löschen</summary>
        <p className="text-slate-600 my-2">Löscht {pupil.name} endgültig: die Akte mit allen Noten und alle Einträge in Kursen, auch in früheren Schuljahren. Zum Beispiel aus Datenschutzgründen, wenn das Kind die Schule verlassen hat. Sichere vorher den Schülerbogen als PDF.</p>
        <ConfirmButton confirmText="Ja, endgültig löschen" icon={<Trash2 size={16} />} onConfirm={() => { update((s) => L.deletePupil(s, pid)); notify(`Akte von ${pupil.name} gelöscht`); onClose(); }}>Akte endgültig löschen</ConfirmButton>
      </details>
    </Modal>
  );
}

function EntryForm({ initial, onSave, onCancel }) {
  const [f, setF] = useState(initial);
  const [val, setVal] = useState(initial.value == null ? '' : L.fmtGrade(initial.value));
  const [err, setErr] = useState('');
  const submit = (e) => {
    e.preventDefault();
    const r = L.parseGrade(val);
    if (!r.ok || r.value == null) { setErr('Bitte eine Note von 1 bis 6 eingeben.'); return; }
    if (!String(f.subject).trim()) { setErr('Bitte ein Fach angeben.'); return; }
    onSave({ ...f, subject: String(f.subject).trim(), value: r.value, grade: Number(f.grade), half: Number(f.half) });
  };
  return (
    <form onSubmit={submit} className="mt-4 rounded-2xl bg-slate-50 p-3 space-y-3">
      <Segmented value={f.kind} onChange={(k) => setF({ ...f, kind: k })} options={[['zeugnis', 'Zeugnisnote'], ['quartal', 'Quartalsnote'], ['ka', 'Klassenarbeit']]} small />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div><label className={label} htmlFor="ef-subject">Fach</label><input id="ef-subject" className={input} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></div>
        <div><label className={label} htmlFor="ef-grade">Jahrgang</label><select id="ef-grade" className={input} value={f.grade} onChange={(e) => setF({ ...f, grade: Number(e.target.value) })}>{[5, 6, 7, 8, 9, 10, 11, 12, 13].map((g) => <option key={g} value={g}>Klasse {g}</option>)}</select></div>
        <div><label className={label} htmlFor="ef-half">Halbjahr</label><select id="ef-half" className={input} value={f.half} onChange={(e) => setF({ ...f, half: Number(e.target.value) })}><option value={1}>1. Halbjahr</option><option value={2}>2. Halbjahr</option></select></div>
        <div><label className={label} htmlFor="ef-year">Schuljahr</label><select id="ef-year" className={input} value={f.schoolYear} onChange={(e) => setF({ ...f, schoolYear: e.target.value })}>{[-6, -5, -4, -3, -2, -1, 0].map((d) => L.shiftSchoolYear(L.currentSchoolYear(), d)).map((y) => <option key={y} value={y}>{y}</option>)}</select></div>
      </div>
      <div className="grid grid-cols-[1fr_100px] gap-2">
        {f.kind === 'ka' ? <div><label className={label} htmlFor="ef-title">Titel</label><input id="ef-title" className={input} placeholder="z. B. KA 2: Brüche" value={f.title || ''} onChange={(e) => setF({ ...f, title: e.target.value })} /></div> : <div />}
        <div><label className={label} htmlFor="ef-value">Note</label><input id="ef-value" inputMode="decimal" className={`${input} text-center font-semibold`} value={val} onChange={(e) => setVal(e.target.value)} /></div>
      </div>
      {err && <p className="text-sm text-rose-700">{err}</p>}
      <div className="flex justify-end gap-2"><button type="button" className={btnGhost} onClick={onCancel}>Abbrechen</button><button type="submit" className={btnPrimary}><Check size={18} />Speichern</button></div>
    </form>
  );
}

/* ---------- E/G-Einstufung ---------- */

function GradeInput({ value, onCommit, ariaLabel }) {
  const [t, setT] = useState(L.fmtNum(value, 1));
  useEffect(() => setT(L.fmtNum(value, 1)), [value]);
  return <input aria-label={ariaLabel} inputMode="decimal" className={`${input} !w-16 text-center`} value={t} onChange={(e) => setT(e.target.value)} onBlur={() => { const r = L.parseGrade(t); if (r.ok && r.value) onCommit(r.value); else setT(L.fmtNum(value, 1)); }} />;
}

function EGView({ state, update, tagsById, openPupil, offer }) {
  const prefs = state.prefs;
  const setP = (k, v) => update((s) => { s.prefs[k] = v; });
  const subject = 'Mathematik';
  const candidates = state.courses.filter((c) => L.subjectKey(c.subject) === L.subjectKey(subject));
  const defaultCourse = candidates.find((c) => !c.archived && c.grade === 7) || candidates.find((c) => !c.archived) || candidates[0];
  const [courseSel, setCourseSel] = useState(null);
  const courseId = courseSel || (defaultCourse ? defaultCourse.id : 'all');
  const course = state.courses.find((c) => c.id === courseId);
  const maxGrade = (course && course.grade) || 7;
  const mathIds = new Set(candidates.flatMap((c) => c.studentIds));
  const pupils = course ? L.coursePupils(state, course) : L.sortByName(state.pupils.filter((p) => mathIds.has(p.id) || (state.history[p.id] || []).some((e) => L.subjectKey(e.subject) === 'mathematik')));
  const rows = pupils.map((p) => ({ p, d: L.developmentFor(state, p.id, subject, maxGrade, prefs, tagsById) }));
  const periods = [];
  for (let g = 5; g <= maxGrade; g++) { periods.push([g, 1]); periods.push([g, 2]); }
  const count = { E: 0, G: 0, '?': 0 };
  rows.forEach((r) => { if (r.d.suggestion) count[r.d.suggestion]++; });
  const badge = { E: 'bg-emerald-600 text-white', G: 'bg-amber-400 text-amber-950', '?': 'bg-white text-slate-700 border border-slate-300' };
  const sugText = { E: 'E-Kurs', G: 'G-Kurs', '?': 'Grenzfall' };

  const exportCsv = () => {
    const gs = [...new Set(periods.map(([g]) => g))];
    const head = ['Schüler', ...periods.map(([g, h]) => `Zeugnis ${g}.${h}`), ...gs.map((g) => `KA-Schnitt Kl. ${g}`), 'Zeugnis-Schnitt', 'KA-Schnitt', 'Wert', 'Entwicklung', 'Vorschlag'];
    const lines = rows.map(({ p, d }) => [
      p.name,
      ...periods.map(([g, h]) => { const z = d.zeugnis.find((e) => e.grade === g && e.half === h); const l = d.liveUsed.find((e) => e.grade === g && e.half === h); return z ? L.fmtGrade(z.value) : l ? `${L.fmtNum(l.value)} (aktuell)` : ''; }),
      ...gs.map((g) => { const v = d.kaByGrade[g]; return v && v.length ? L.fmtNum(v.reduce((a, b) => a + b, 0) / v.length) : ''; }),
      L.fmtNum(d.zAvg), L.fmtNum(d.kaAvg), L.fmtNum(d.score), d.trend ? { up: 'verbessert', flat: 'stabil', down: 'verschlechtert' }[d.trend] : '', d.suggestion ? sugText[d.suggestion] : '',
    ]);
    offer(`EG-Einstufung_${subject}_${course ? course.name : 'alle'}_${L.todayISO()}.csv`.replace(/[\s/]+/g, '_'), L.csv([head, ...lines]));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900">E/G-Kurszuweisung Mathematik</h1>
          <p className="text-slate-500 text-sm">Entwicklung seit Klasse 5 aus Zeugnisnoten und Klassenarbeiten in Mathematik, mit Vorschlag für E- oder G-Kurs.</p>
        </div>
        <button className={btnGhost} onClick={exportCsv} disabled={!rows.length}><FileSpreadsheet size={18} />CSV für die Konferenz</button>
      </div>

      <section className={`${card} p-4 sm:p-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-4`}>
        <div><label className={label} htmlFor="eg-course">Kurs</label>
          <select id="eg-course" className={input} value={courseId} onChange={(e) => setCourseSel(e.target.value)}>
            {candidates.map((c) => <option key={c.id} value={c.id}>{c.name} {c.subject} ({c.schoolYear}){c.archived ? ' – abgeschlossen' : ''}</option>)}
            <option value="all">Alle Mathe-Schüler</option>
          </select></div>
        <div>
          <span className={label}>Grenzen (Wert)</span>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-emerald-700 font-semibold whitespace-nowrap">E bis</span>
            <GradeInput ariaLabel="E-Kurs bis" value={prefs.egLower} onCommit={(v) => setP('egLower', v)} />
            <span className="text-amber-700 font-semibold whitespace-nowrap">G ab</span>
            <GradeInput ariaLabel="G-Kurs ab" value={prefs.egUpper} onCommit={(v) => setP('egUpper', v)} />
          </div>
        </div>
        <label className="flex items-center gap-3 min-h-[44px] self-end"><input type="checkbox" className="h-5 w-5 accent-sky-800" checked={prefs.eg7double} onChange={(e) => setP('eg7double', e.target.checked)} /><span>Aktuelles Schuljahr (Klasse {maxGrade}) zählt doppelt<span className="block text-xs text-slate-500">Die neuesten Noten sagen am meisten über das Kind aus.</span></span></label>
        <p className="sm:col-span-2 lg:col-span-3 text-xs text-slate-500 leading-relaxed">Wert = Mittel aus Zeugnis-Schnitt und KA-Schnitt (Klasse 5 bis {maxGrade}). Solange das Zeugnis des laufenden Halbjahrs noch nicht gespeichert ist, zählt der aktuelle Gesamtschnitt wie eine Zeugnisnote. Entwicklung = Trend der Zeugnisnoten. Der Vorschlag ist eine Gesprächsgrundlage, die Entscheidung trifft die Zeugniskonferenz nach den Vorgaben deiner Schule.</p>
      </section>

      <div className="flex flex-wrap gap-2 text-sm">
        <span className="rounded-full bg-emerald-50 text-emerald-800 px-3 py-1 font-semibold tabular-nums">{count.E} E-Kurs</span>
        <span className="rounded-full bg-amber-50 text-amber-800 px-3 py-1 font-semibold tabular-nums">{count.G} G-Kurs</span>
        <span className="rounded-full bg-slate-100 text-slate-700 px-3 py-1 font-semibold tabular-nums">{count['?']} Grenzfälle</span>
      </div>

      {rows.length === 0 ? <EmptyState icon={<GraduationCap />} title="Keine Schüler" text={candidates.length ? 'Wähle einen Mathekurs mit Schülern aus.' : 'Lege zuerst einen Mathematik-Kurs an.'} /> : (
        <section className={`${card} relative overflow-x-auto`}>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="text-xs uppercase tracking-wider text-slate-500 border-b border-slate-100">
                <th className="text-left px-4 py-3 font-semibold">Schüler</th>
                {periods.map(([g, h]) => <th key={`${g}${h}`} className="px-2 py-3 font-semibold text-center">{g}.{h}</th>)}
                <th className="px-2 py-3 font-semibold text-right whitespace-nowrap">Zeugnis Ø</th>
                <th className="px-2 py-3 font-semibold text-right whitespace-nowrap">KA Ø</th>
                <th className="px-2 py-3 font-semibold text-right">Wert<Help label="Was heißt Wert?">Mittel aus Zeugnis-Schnitt und KA-Schnitt seit Klasse 5. Klasse 7 zählt doppelt, wenn eingestellt. Bis zur E-Grenze: E-Kurs, ab der G-Grenze: G-Kurs.</Help></th>
                <th className="px-2 py-3 font-semibold text-center">Entw.<Help label="Was heißt Entw.?">Wie sich die Zeugnisnoten über die Halbjahre entwickeln. Pfeil nach oben heißt: wird besser.</Help></th>
                <th className="px-3 py-3 font-semibold text-center">Vorschlag<Help label="Was heißt Vorschlag?">E-Kurs, G-Kurs oder „?“ für einen Grenzfall. Das ist eine Gesprächsgrundlage für die Zeugniskonferenz.</Help></th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ p, d }) => (
                <tr key={p.id} onClick={() => openPupil(p.id)} className={`cursor-pointer border-b border-slate-50 last:border-0 hover:bg-sky-50/60 ${d.suggestion === '?' ? 'bg-slate-50' : ''}`}>
                  <td className="px-4 py-2.5 font-semibold text-slate-800 whitespace-nowrap">{p.name}<div className="text-[11px] font-normal text-slate-400">{d.ka.length} KAs</div></td>
                  {periods.map(([g, h]) => {
                    const z = d.zeugnis.find((e) => e.grade === g && e.half === h);
                    const l = d.liveUsed.find((e) => e.grade === g && e.half === h);
                    return <td key={`${g}${h}`} className="px-2 py-2.5 text-center tabular-nums">{z ? <span className={`font-semibold ${gradeTone(z.value)}`}>{L.fmtGrade(z.value)}</span> : l ? <span className={`italic ${gradeTone(l.value)}`} title="aktueller Schnitt">{L.fmtNum(l.value, 1)}</span> : <span className="text-slate-300">–</span>}</td>;
                  })}
                  <td className={`px-2 py-2.5 text-right tabular-nums ${gradeTone(d.zAvg)}`}>{L.fmtNum(d.zAvg)}</td>
                  <td className={`px-2 py-2.5 text-right tabular-nums ${gradeTone(d.kaAvg)}`}>{L.fmtNum(d.kaAvg)}</td>
                  <td className={`px-2 py-2.5 text-right tabular-nums font-bold text-base ${gradeTone(d.score)}`}>{L.fmtNum(d.score)}</td>
                  <td className="px-2 py-2.5 text-center"><TrendIcon trend={d.trend} /></td>
                  <td className="px-3 py-2.5 text-center">{d.suggestion ? <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap ${badge[d.suggestion]}`}>{sugText[d.suggestion]}</span> : <span className="text-slate-300">–</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <p className="text-xs text-slate-500">Kursiv: aktueller Schnitt aus dem laufenden Kurs. Fehlende Noten aus Klasse 5 und 6 trägst du in der Schülerakte unter „Altdaten nachtragen“ nach.</p>
    </div>
  );
}

/* ---------- Einstellungen ---------- */

function KeyBounds({ title, hint, bounds, onSave }) {
  const [b, setB] = useState(bounds.map(String));
  const [err, setErr] = useState('');
  useEffect(() => setB(bounds.map(String)), [bounds.join(',')]);
  const commit = () => {
    const nums = b.map((x) => Number(String(x).replace(',', '.')));
    if (nums.some((x) => !(x >= 0 && x <= 100)) || nums.some((x, i) => i > 0 && x >= nums[i - 1])) { setErr('Die Prozentwerte müssen von Note 1 bis 5 kleiner werden.'); return; }
    setErr('');
    if (nums.join(',') !== bounds.join(',')) onSave(nums);
  };
  return (
    <div className="rounded-2xl border border-slate-100 p-3">
      <div className="font-semibold text-slate-800">{title}</div>
      <div className="text-xs text-slate-500 mb-2">{hint}</div>
      <div className="grid grid-cols-3 gap-2">
        {b.map((v, i) => (
          <label key={i} className="flex flex-col items-center gap-1 text-xs text-slate-500">
            <span className="font-semibold text-slate-800 text-sm">Note {i + 1}</span>
            <span className="flex items-center gap-1">ab<input inputMode="decimal" className={`${input} !w-14 !px-1 text-center`} value={v} aria-label={`${title}: Note ${i + 1} ab Prozent`}
              onChange={(e) => { const n = [...b]; n[i] = e.target.value; setB(n); }} onBlur={commit} />%</span>
          </label>
        ))}
        <div className="flex flex-col items-center gap-1 text-xs text-slate-500"><span className="font-semibold text-slate-800 text-sm">Note 6</span><span className="min-h-[44px] flex items-center">darunter</span></div>
      </div>
      {err && <p className="text-sm text-rose-700 mt-1">{err}</p>}
    </div>
  );
}

function GradeKeyEditor({ state, update, notify }) {
  const eg = L.getKey(state.prefs);
  const plain = L.getKey(state.prefs, { subject: 'Physik' });
  const save = (field, patch) => {
    update((s) => {
      if (field === 'gradeKeyPlain') s.prefs.gradeKeyPlain = { bounds: patch.bounds };
      else s.prefs.gradeKey = { ...L.getKey(s.prefs), ...patch };
      L.recomputePointExams(s);
    });
    notify('Notenschlüssel gespeichert');
  };
  return (
    <section className={`${card} p-4 sm:p-5`}>
      <h2 className="font-display text-lg font-semibold mb-1 flex items-center gap-2"><SlidersHorizontal size={20} className="text-sky-700" />Notenschlüssel</h2>
      <p className="text-sm text-slate-600 mb-3">Gilt, wenn du bei einer Prüfung eine Höchstpunktzahl einträgst. Die App nimmt automatisch den passenden Schlüssel. Startwerte aus euren schulinternen Lehrplänen.</p>
      <div className="space-y-3">
        <KeyBounds title="Mathe ab Klasse 7, 2. Halbjahr (E/G)" hint="Mit Fachleistungsdifferenzierung: ab 7.2 binnendifferenziert, ab 8 E- und G-Kurse" bounds={eg.bounds} onSave={(nums) => save('gradeKey', { bounds: nums })} />
        <KeyBounds title="Mathe Klasse 5 bis 7.1, Physik" hint="Ohne Fachleistungsdifferenzierung" bounds={plain.bounds} onSave={(nums) => save('gradeKeyPlain', { bounds: nums })} />
      </div>
      <label className="mt-3 flex items-center gap-3 min-h-[44px]"><input type="checkbox" className="h-5 w-5 accent-sky-800" checked={eg.tendency} onChange={(e) => save('gradeKey', { tendency: e.target.checked })} />Mit Tendenzen: oberes Drittel einer Note gibt „+“, unteres Drittel „-“</label>
    </section>
  );
}

function UnlockForm({ syncRef, notify }) {
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async (e) => {
    e.preventDefault(); if (!pw) return;
    setBusy(true); setErr('');
    const ok = syncRef.current ? await syncRef.current.unlock(pw) : false;
    setBusy(false);
    if (ok) { setPw(''); notify('Entsperrt. Der Abgleich läuft wieder.'); } else setErr('Das Passwort stimmt nicht.');
  };
  return (
    <form className="flex flex-wrap gap-2" onSubmit={go}>
      <input type="password" autoComplete="current-password" aria-label="Passwort" className={`${input} flex-1 min-w-[180px]`} placeholder="Passwort" value={pw} onChange={(e) => setPw(e.target.value)} />
      <button className={btnPrimary} type="submit" disabled={busy || !pw}>{busy ? <Loader2 size={18} className="animate-spin" /> : <KeyRound size={18} />}Entsperren</button>
      {err && <p className="w-full text-sm text-rose-700">{err}</p>}
    </form>
  );
}

function EncryptionBox({ state, sync, syncRef, notify, doRefresh }) {
  const [, setTick] = useState(0);
  const [form, setForm] = useState(false);
  const [pw, setPw] = useState({ a: '', b: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const on = C.isOn();
  const withToken = () => (D.hasValidToken() ? Promise.resolve() : D.requestToken(false));
  // Vor dem Festlegen erst abgleichen: Hat ein anderes Gerät schon ein Passwort festgelegt, fragt die App danach.
  const openForm = () => {
    setBusy(true); setErr('');
    const ready = withToken(); // im Tipp-Ereignis starten
    ready.then(() => syncRef.current.syncNow()).catch(() => {}).then(() => {
      setBusy(false);
      if (syncRef.current && syncRef.current.status.mode !== 'locked') setForm(true);
    });
  };
  const save = async (e) => {
    e.preventDefault();
    if (pw.a.length < 8) { setErr('Bitte mindestens 8 Zeichen.'); return; }
    if (pw.a !== pw.b) { setErr('Die beiden Passwörter sind nicht gleich.'); return; }
    setBusy(true); setErr('');
    const ready = withToken(); // im Tipp-Ereignis starten
    try {
      await ready;
      await syncRef.current.syncNow(); // erst prüfen, ob Drive schon verschlüsselt ist
      if (syncRef.current.status.mode === 'locked' && !on) { setBusy(false); setForm(false); return; }
      await C.setPassword(pw.a);
      await syncRef.current.syncNow(); // schreibt die Drive-Datei verschlüsselt neu
      setForm(false); setPw({ a: '', b: '' }); setTick((t) => t + 1);
      notify('Verschlüsselung ist an. Google sieht nur noch Zeichensalat.', 'info');
    } catch (ex) { setErr('Hat nicht geklappt. Bitte noch einmal versuchen.'); }
    setBusy(false);
  };
  const replaceBackups = () => {
    setBusy(true);
    const ready = withToken();
    ready.then(() => D.listBackups())
      .then(async (old) => {
        await D.writeBackup(JSON.stringify(state)); // erst das neue (verschlüsselte) Backup, dann die alten löschen
        for (const f of old) await D.deleteFile(f.id);
        return old.length;
      })
      .then((n) => { setBusy(false); notify(`${n} alte Backups gelöscht, ein neues verschlüsseltes angelegt.`, 'info'); })
      .catch(() => { setBusy(false); notify('Das Aufräumen hat nicht geklappt. Bitte später noch einmal.', 'err'); });
  };
  if (sync.mode === 'locked') {
    return (
      <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
        <div className="font-semibold text-slate-800 flex items-center gap-2"><Lock size={17} className="text-amber-700" />Verschlüsselt: Passwort eingeben</div>
        <p className="text-sm text-slate-600 mt-0.5 mb-2">Auf einem anderen Gerät hast du ein Passwort festgelegt. Gib es hier einmal ein.</p>
        <UnlockForm syncRef={syncRef} notify={notify} />
      </div>
    );
  }
  return (
    <div className="mt-3 rounded-2xl border border-slate-100 bg-slate-50/60 p-3">
      <div className="font-semibold text-slate-800 flex items-center gap-2"><Lock size={17} className="text-sky-700" />Verschlüsselung {on ? <span className="rounded-full bg-emerald-50 text-emerald-800 px-2 py-0.5 text-xs font-semibold">an</span> : <span className="rounded-full bg-slate-100 text-slate-600 px-2 py-0.5 text-xs font-semibold">aus</span>}</div>
      <p className="text-sm text-slate-600 mt-0.5">{on ? 'Abgleich und Backups in Google Drive sind mit deinem Passwort verschlüsselt. Google kann Namen und Noten nicht lesen.' : 'Mit einem Passwort werden Abgleich und Backups verschlüsselt. Dann kann Google Namen und Noten nicht mehr lesen.'}</p>
      {!form && (
        <div className="flex flex-wrap gap-2 mt-2">
          <button className={on ? btnGhost : btnPrimary} disabled={busy} onClick={openForm}>{busy ? <Loader2 size={18} className="animate-spin" /> : <KeyRound size={18} />}{on ? 'Passwort ändern' : 'Passwort festlegen'}</button>
          {on && <ConfirmButton className={btnGhost} confirmText="Ja, alte löschen" icon={<Trash2 size={18} />} disabled={busy} onConfirm={replaceBackups}>Alte unverschlüsselte Backups löschen</ConfirmButton>}
          {on && <ConfirmButton className={btnGhost} confirmText="Ja, ausschalten" onConfirm={() => { C.turnOff(); setTick((t) => t + 1); doRefresh(false); notify('Verschlüsselung ist aus.'); }}>Ausschalten</ConfirmButton>}
        </div>
      )}
      {form && (
        <form className="mt-2 space-y-2" onSubmit={save}>
          <p className="text-sm text-amber-800 bg-amber-50 rounded-xl px-3 py-2">Merke dir das Passwort gut, am besten im Passwort-Manager. Auf deinen anderen Geräten gibst du es einmal ein. Ohne Passwort lassen sich die Daten in Drive nicht mehr öffnen. Auf deinen Geräten bleiben sie trotzdem.</p>
          <input type="password" autoComplete="new-password" aria-label="Neues Passwort" className={input} placeholder="Neues Passwort (mindestens 8 Zeichen)" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} />
          <input type="password" autoComplete="new-password" aria-label="Passwort wiederholen" className={input} placeholder="Passwort wiederholen" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} />
          {err && <p className="text-sm text-rose-700">{err}</p>}
          <div className="flex gap-2 justify-end">
            <button type="button" className={btnGhost} onClick={() => { setForm(false); setPw({ a: '', b: '' }); }}>Abbrechen</button>
            <button type="submit" className={btnPrimary} disabled={busy}>{busy ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}Speichern</button>
          </div>
        </form>
      )}
    </div>
  );
}

function SettingsView({ state, update, notify, offer, replaceAll, sync, doRefresh, syncRef }) {
  const [newTag, setNewTag] = useState({ label: '', cat: 'pos' });
  const [importData, setImportData] = useState(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [drive, setDrive] = useState({ busy: false, last: null, error: null });
  const [cid, setCid] = useState(D.getClientId());
  const { can: canInstall, install } = useInstall();
  const fileRef = useRef();

  const parseImport = async (raw) => {
    let text = raw;
    try { text = await C.unwrap(raw); } catch (e) { notify('Dieses Backup ist mit einem anderen Passwort verschlüsselt. Gib unter „Deine Daten“ zuerst das passende Passwort ein.', 'err'); return; }
    try { const d = JSON.parse(text); if (!L.isValidState(d)) throw new Error(); setImportData(L.normalize(d)); }
    catch (e) { notify('Die Datei ist kein gültiges Notenliste-Backup', 'err'); }
  };
  const tagUse = (id) => state.courses.reduce((n, c) => n + c.lessons.reduce((m, l) => m + Object.values(l.entries).filter((e) => e.tags.includes(id)).length, 0), 0);
  const backupNow = () => {
    setDrive((d) => ({ ...d, busy: true, error: null }));
    const ready = D.hasValidToken() ? Promise.resolve() : D.requestToken(false); // im Tipp-Ereignis starten
    ready.then(() => D.writeBackup(JSON.stringify(state)))
      .then((r) => {
        update((s) => { s.prefs.lastBackup = new Date().toISOString(); });
        setDrive({ busy: false, last: r, error: null });
        notify('Backup in Google Drive gespeichert', 'info');
      })
      .catch((e) => setDrive({ busy: false, last: null, error: e && e.code === 'not_ready' ? 'Melde dich zuerst oben mit Google an.' : `Backup fehlgeschlagen${e && e.message ? ': ' + e.message : ''}` }));
  };
  const syncText = {
    synced: 'Deine Daten werden über Google Drive zwischen Mac, iPad und Handy abgeglichen. Bei offener App alle 60 Sekunden und nach jeder Änderung.',
    syncing: 'Abgleich läuft.',
    starting: 'App startet.',
    expired: 'Kurz pausiert. Tippe auf „Jetzt abgleichen“.',
    offline: 'Gerade keine Verbindung. Änderungen bleiben auf dem Gerät und werden später abgeglichen.',
    error: sync.error,
    signedout: 'Nicht angemeldet. Die Daten liegen nur auf diesem Gerät.',
    noconfig: 'Der Google-Zugang ist noch nicht eingerichtet. Die Daten liegen nur auf diesem Gerät.',
    locked: 'Pausiert: Auf diesem Gerät fehlt das Passwort (siehe unten).',
  }[sync.mode];
  const signedIn = sync.mode !== 'signedout' && sync.mode !== 'noconfig';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-slate-900">Einstellungen</h1>
        <p className="text-slate-500 text-sm">Daten, Notenschlüssel und Beobachtungen.</p>
      </div>

      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <section className={`${card} p-4 sm:p-5 lg:col-span-2`}>
          <h2 className="font-display text-lg font-semibold mb-1 flex items-center gap-2"><Cloud size={20} className="text-sky-700" />Deine Daten</h2>
          <p className="text-sm text-slate-600 mb-3">{signedIn ? <>Angemeldet mit Google{sync.email ? <> als <b className="text-slate-800">{sync.email}</b></> : ''}. Beides läuft automatisch.</> : 'Melde dich mit Google an. Dann laufen Abgleich und Backup automatisch. Ohne Anmeldung liegen die Daten nur auf diesem Gerät.'}</p>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-slate-100 bg-slate-50/60 p-3">
              <div className="font-semibold text-slate-800 flex items-center gap-2"><RefreshCw size={17} className="text-sky-700" />Abgleich</div>
              <p className="text-sm text-slate-600 mt-0.5">Hält Mac, iPad und Handy auf demselben Stand.</p>
              <p className="text-xs text-slate-500 mt-1.5">{sync.mode === 'synced' ? `Zuletzt: ${sync.lastSync ? timeAgo(sync.lastSync) : 'gerade eben'}.` : signedIn ? syncText : 'Aus.'}</p>
              {signedIn && <button className={`${btnGhost} mt-2 w-full`} onClick={() => doRefresh(false)}><RefreshCw size={18} />Jetzt abgleichen</button>}
            </div>
            <div className="rounded-2xl border border-slate-100 bg-slate-50/60 p-3">
              <div className="font-semibold text-slate-800 flex items-center gap-2"><ShieldCheck size={17} className="text-sky-700" />Backup</div>
              <p className="text-sm text-slate-600 mt-0.5">Sicherheitskopie zum Zurückholen, falls etwas schiefgeht. Einmal pro Woche.</p>
              <p className="text-xs text-slate-500 mt-1.5">Letztes Backup: {state.prefs.lastBackup ? new Date(state.prefs.lastBackup).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) : 'noch keins'}.</p>
              {signedIn && <button className={`${btnGhost} mt-2 w-full`} onClick={backupNow} disabled={drive.busy}>{drive.busy ? <Loader2 size={18} className="animate-spin" /> : <Upload size={18} />}Jetzt sichern</button>}
            </div>
          </div>
          {signedIn && <EncryptionBox state={state} sync={sync} syncRef={syncRef} notify={notify} doRefresh={doRefresh} />}
          {drive.error && <p className="text-sm text-rose-700 mt-2 flex gap-1.5"><AlertTriangle size={16} className="shrink-0 mt-0.5" />{drive.error}</p>}
          {drive.last && <p className="text-sm text-emerald-800 mt-2">Gesichert als „{drive.last.name}“.{drive.last.link && <> <a className="underline" href={drive.last.link} target="_blank" rel="noopener noreferrer">In Drive öffnen</a></>}</p>}
          {!signedIn && <button className={`${btnPrimary} mt-3`} disabled={sync.mode === 'noconfig'} onClick={() => doRefresh(true)}><LogIn size={18} />Mit Google anmelden</button>}
          {importData && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
              <p className="text-amber-900 mb-2"><b>Backup gefunden:</b> {importData.courses.length} Kurse, {importData.pupils.length} Schüler. Beim Laden werden die aktuellen Daten auf allen Geräten ersetzt.</p>
              <div className="flex gap-2">
                <button className={`${btn} bg-amber-500 text-white hover:bg-amber-600`} onClick={() => { replaceAll(importData); setImportData(null); notify('Backup geladen'); }}><Check size={18} />Ersetzen &amp; laden</button>
                <button className={btnGhost} onClick={() => setImportData(null)}>Abbrechen</button>
              </div>
            </div>
          )}
          <details className="mt-4 text-sm group" open={sync.mode === 'noconfig'}>
            <summary className="cursor-pointer text-sky-800 font-medium min-h-[36px] flex items-center gap-1"><ChevronDown size={16} className="transition-transform group-open:rotate-180" />Backup zurückholen und weitere Optionen</summary>
            <div className="mt-2 space-y-4">
              <div>
                <p className="text-slate-600 mb-2">Backups aus Drive findest du dort im Ordner „Notenliste“. Lade die Datei herunter und hole sie hier zurück.</p>
                <div className="grid sm:grid-cols-3 gap-2 [&>button]:justify-start [&>button]:text-sm">
                  <button className={btnGhost} onClick={() => fileRef.current && fileRef.current.click()}><Download size={18} />Backup zurückholen</button>
                  <button className={btnGhost} onClick={() => { offer(`Notenliste_Backup_${L.todayISO()}.json`, JSON.stringify(state, null, 2)); }}><FileJson size={18} />Backup als Datei</button>
                  <button className={btnGhost} onClick={() => setPasteOpen(true)}><Copy size={18} />Backup einfügen (Text)</button>
                </div>
              </div>
              {signedIn && <div className="flex flex-wrap items-center gap-2">
                <ConfirmButton className={btnGhost} confirmText="Ja, abmelden" icon={<LogOut size={18} />} onConfirm={() => { syncRef.current && syncRef.current.signOut(); notify('Abgemeldet. Die Daten bleiben auf diesem Gerät.'); }}>Bei Google abmelden</ConfirmButton>
              </div>}
              <p className="text-xs text-slate-500 leading-relaxed">Technik: Die Daten liegen in deinem Drive im Ordner „Notenliste“ (Datei „notenliste-daten.json“). Die App sieht nur Dateien, die sie selbst angelegt hat. Ändern zwei Geräte gleichzeitig denselben Kurs, gilt die jüngere Änderung. Google fragt aus Sicherheitsgründen etwa stündlich neu nach.</p>
              <div>
                <label className={label} htmlFor="client-id">Google-Client-ID</label>
                <div className="flex gap-2">
                  <input id="client-id" className={`${input} font-mono text-xs`} placeholder="….apps.googleusercontent.com" value={cid} onChange={(e) => setCid(e.target.value)} />
                  <button className={btnGhost} onClick={() => { D.setClientId(cid); notify('Gespeichert. Die App lädt neu.'); setTimeout(() => window.location.reload(), 600); }}>Speichern</button>
                </div>
              </div>
              <div className="pt-3 border-t border-slate-100">
                <div className="flex flex-wrap gap-2">
                  <ConfirmButton confirmText="Ja, alles löschen" icon={<Trash2 size={18} />} onConfirm={() => { replaceAll(L.emptyState()); notify('Alle Daten gelöscht, du startest leer'); }}>Alles löschen &amp; leer starten</ConfirmButton>
                  <ConfirmButton confirmText="Ja, Demodaten laden" icon={<RotateCcw size={18} />} onConfirm={() => { replaceAll(L.demoState()); notify('Demodaten geladen'); }}>Demodaten zurücksetzen</ConfirmButton>
                </div>
                <p className="mt-2 text-xs text-slate-500">Beide ersetzen alle Daten auf allen Geräten. Sichere vorher ein Backup.</p>
              </div>
            </div>
          </details>
          <input ref={fileRef} id="import-file" type="file" accept=".json,application/json" className="hidden" onChange={(e) => {
            const f = e.target.files && e.target.files[0]; if (!f) return;
            const r = new FileReader(); r.onload = () => parseImport(String(r.result)); r.readAsText(f); e.target.value = '';
          }} />
        </section>

        <section className={`${card} p-4 sm:p-5`}>
          <h2 className="font-display text-lg font-semibold mb-1 flex items-center gap-2"><MonitorDown size={20} className="text-sky-700" />App installieren</h2>
          {isStandalone() ? <p className="text-sm text-emerald-800">Die App ist auf diesem Gerät installiert.</p> : (
            <>
              {canInstall && <button className={`${btnPrimary} mb-3`} onClick={install}><MonitorDown size={18} />Lernkompass installieren</button>}
              <ul className="text-sm text-slate-600 space-y-1.5">
                <li><b>iPad und iPhone (Safari):</b> Teilen-Symbol <Share size={14} className="inline -mt-1" /> antippen, dann „Zum Home-Bildschirm“.</li>
                <li><b>Mac (Chrome):</b> rechts in der Adressleiste auf das Installieren-Symbol klicken. <b>Safari:</b> Ablage, dann „Zum Dock hinzufügen“.</li>
                <li><b>Pixel (Chrome):</b> Menü ⋮, dann „App installieren“.</li>
              </ul>
            </>
          )}
        </section>


        <GradeKeyEditor state={state} update={update} notify={notify} />

        <section className={`${card} p-4 sm:p-5`}>
          <h2 className="font-display text-lg font-semibold mb-1">Beobachtungen</h2>
          <p className="text-sm text-slate-500 mb-3">Die Stichworte, die du beim Bewerten einer Stunde antippen kannst.</p>
          <div className="space-y-3 mb-4">
            {['pos', 'orga', 'stoer'].map((cat) => (
              <div key={cat}>
                <div className={label}>{L.TAG_CATS[cat].label}</div>
                <div className="flex flex-wrap gap-2">
                  {state.tags.filter((t) => t.cat === cat).map((t) => (
                    <span key={t.id} className={`inline-flex items-center gap-1 pl-3 pr-1 min-h-[40px] rounded-full border text-sm font-medium ${CHIP[cat].soft}`}>
                      {t.label}
                      <ActionButton className="h-8 w-8 rounded-full flex items-center justify-center hover:bg-white/80" icon={<X size={15} />} onConfirm={() => {
                        const used = tagUse(t.id);
                        update((s) => { s.tags = s.tags.filter((x) => x.id !== t.id); });
                        notify(used ? `„${t.label}“ gelöscht (war ${used}× vergeben)` : `„${t.label}“ gelöscht`);
                      }}><span className="sr-only">{t.label} löschen</span></ActionButton>
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <form className="flex flex-wrap gap-2" onSubmit={(e) => {
            e.preventDefault();
            const l = newTag.label.trim(); if (!l) return;
            if (state.tags.some((t) => t.label.toLowerCase() === l.toLowerCase())) { notify('Diese Beobachtung gibt es schon', 'err'); return; }
            update((s) => { s.tags.push({ id: 't_' + L.uid(), label: l, cat: newTag.cat }); });
            setNewTag({ ...newTag, label: '' }); notify(`„${l}“ hinzugefügt`);
          }}>
            <input id="new-tag" className={`${input} flex-1 min-w-[160px]`} placeholder="z. B. Hausaufgabe vorgestellt" value={newTag.label} onChange={(e) => setNewTag({ ...newTag, label: e.target.value })} aria-label="Neue Beobachtung" />
            <select id="new-tag-cat" className={`${input} !w-auto`} value={newTag.cat} onChange={(e) => setNewTag({ ...newTag, cat: e.target.value })} aria-label="Kategorie">
              <option value="pos">Positiv (grün)</option><option value="orga">Orga (gelb)</option><option value="stoer">Störung (rot)</option>
            </select>
            <button className={btnPrimary} type="submit" disabled={!newTag.label.trim()}><Plus size={18} />Hinzufügen</button>
          </form>
        </section>

        <section className="rounded-2xl bg-emerald-50 border border-emerald-100 p-4 sm:p-5 text-sm text-emerald-900 space-y-2">
          <div className="flex items-center gap-2 font-display text-lg font-semibold"><ShieldCheck size={20} className="text-emerald-700" />Datenschutz</div>
          <p>Die App hat keinen eigenen Server. Die Daten liegen auf deinen Geräten und, wenn du angemeldet bist, als Datei in deinem eigenen Google Drive. Mit einem Passwort unter „Deine Daten“ wird die Drive-Datei verschlüsselt, dann kann auch Google sie nicht lesen. Das Passwort verlässt dein Gerät nie.</p>
          <p>Am sichersten sind Vornamen mit Kürzel statt voller Namen.</p>
        </section>
      </div>

      <Modal open={pasteOpen} onClose={() => setPasteOpen(false)} title="Backup einfügen"
        footer={<div className="flex justify-end"><button className={btnPrimary} disabled={!pasteText.trim()} onClick={() => { parseImport(pasteText); setPasteOpen(false); setPasteText(''); }}><Check size={18} />Prüfen</button></div>}>
        <p className="text-sm text-slate-600 mb-2">Füge den Inhalt einer Backup-Datei ein. Du siehst danach, was geladen wird.</p>
        <textarea id="paste-backup" className={`${input} font-mono text-xs h-56 py-2`} value={pasteText} onChange={(e) => setPasteText(e.target.value)} placeholder='{"version":2,…}' />
      </Modal>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
