import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Plus, Trash2, Pencil, Check, X, ChevronLeft, ChevronRight, History, Save, Users, BookOpen,
  AlertTriangle, FileSpreadsheet, FileDown, Mail, Printer, TrendingUp, TrendingDown, ArrowRight, Archive, ArchiveRestore, Lock, FolderOpen, UserMinus, Search,
} from 'lucide-react';
import * as L from './logic.js';
import {
  LESSON_STYLE, LESSON_BTN_ACTIVE, CHIP, gradeTone, btn, btnPrimary, btnGhost, btnDanger, input, card, label,
  Modal, ConfirmButton, ActionButton, Help, TrendIcon, TagPill, EmptyState, Segmented, PupilBadges } from './ui.jsx';

const useCourseUpdate = (update, course) => (fn, after) => update((s) => { const c = s.courses.find((x) => x.id === course.id); if (c) fn(c, s); if (after) after(s); });

/* ---------- Stunden-Bewertung ---------- */

/* ---------- Sitzplan ---------- */

function autoSeat(seating, ids) {
  const taken = new Set(Object.values(seating.pos));
  const free = [];
  for (let r = 0; r < seating.rows; r++) for (let c = 0; c < seating.cols; c++) if (!taken.has(`${r}-${c}`)) free.push(`${r}-${c}`);
  ids.filter((id) => !seating.pos[id]).forEach((id) => { const f = free.shift(); if (f) seating.pos[id] = f; });
}

function SeatPlan({ course, pupils, entryOf, onOpen, upd }) {
  const [edit, setEdit] = useState(false);
  const [sel, setSel] = useState(null); // ausgewählter Schüler beim Umsetzen
  const seating = course.seating || { rows: 4, cols: 6, pos: {} };
  const ids = pupils.map((p) => p.id);
  const byPos = {};
  Object.entries(seating.pos).forEach(([pid, k]) => { if (ids.includes(pid)) byPos[k] = pid; });
  const unplaced = pupils.filter((p) => !Object.values(byPos).includes(p.id));
  const byId = Object.fromEntries(pupils.map((p) => [p.id, p]));
  const save = (fn) => upd((c) => { c.seating = c.seating ? { ...c.seating, pos: { ...c.seating.pos } } : { rows: 4, cols: 6, pos: {} }; fn(c.seating); });
  // Beim ersten Öffnen alle der Reihe nach setzen
  useEffect(() => { if (!course.seating) save((st) => { st.rows = Math.max(3, Math.ceil(ids.length / 6)); autoSeat(st, ids); }); }, [course.id]);
  const tapSeat = (key) => {
    const occupant = byPos[key];
    if (!edit) { if (occupant) onOpen(occupant); return; }
    if (!sel) { if (occupant) setSel(occupant); return; }
    if (sel === occupant) { setSel(null); return; }
    save((st) => { const from = st.pos[sel]; st.pos[sel] = key; if (occupant) { if (from) st.pos[occupant] = from; else delete st.pos[occupant]; } });
    setSel(null);
  };
  const resize = (dr, dc) => save((st) => {
    st.rows = Math.max(1, Math.min(10, st.rows + dr)); st.cols = Math.max(1, Math.min(10, st.cols + dc));
    Object.entries(st.pos).forEach(([pid, k]) => { const [r, c] = k.split('-').map(Number); if (r >= st.rows || c >= st.cols) delete st.pos[pid]; });
  });
  const Stepper = ({ text, onMinus, onPlus }) => (
    <span className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-1">
      <button className="h-10 w-10 rounded-lg hover:bg-slate-100 text-lg" onClick={onMinus} aria-label={`${text} weniger`}>−</button>
      <span className="text-sm tabular-nums w-20 text-center">{text}</span>
      <button className="h-10 w-10 rounded-lg hover:bg-slate-100 text-lg" onClick={onPlus} aria-label={`${text} mehr`}>+</button>
    </span>
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {edit ? (
          <>
            <Stepper text={`${seating.rows} Reihen`} onMinus={() => resize(-1, 0)} onPlus={() => resize(1, 0)} />
            <Stepper text={`${seating.cols} Plätze`} onMinus={() => resize(0, -1)} onPlus={() => resize(0, 1)} />
            <button className={`${btnPrimary} ml-auto`} onClick={() => { setEdit(false); setSel(null); }}><Check size={18} />Fertig</button>
          </>
        ) : <button className={`${btnGhost} ml-auto`} onClick={() => setEdit(true)}><Pencil size={16} />Sitzplan ändern</button>}
      </div>
      {edit && <p className="text-sm text-sky-900 bg-sky-50 rounded-xl px-3 py-2">{sel ? `${byId[sel].name}: Tippe jetzt auf den neuen Platz.` : 'Tippe auf einen Schüler und danach auf seinen neuen Platz. Sitzt dort schon jemand, tauschen beide.'}</p>}
      {unplaced.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-slate-500">Noch ohne Platz:</span>
          {unplaced.map((p) => <button key={p.id} onClick={() => (edit ? setSel(sel === p.id ? null : p.id) : onOpen(p.id))} className={`rounded-full border px-3 min-h-[36px] ${sel === p.id ? 'border-sky-500 bg-sky-100' : 'border-slate-200 bg-white'}`}>{p.name}</button>)}
          {edit && <button className={`${btnGhost} !text-sm`} onClick={() => save((st) => autoSeat(st, ids))}>Auf freie Plätze verteilen</button>}
        </div>
      )}
      <div className="overflow-x-auto pb-1">
        <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${seating.cols}, minmax(84px, 1fr))` }}>
          {Array.from({ length: seating.rows * seating.cols }, (_, i) => {
            // Sicht der Lehrkraft: Tafel unten, vorderste Reihe (0) direkt über der Tafel
            const key = `${seating.rows - 1 - Math.floor(i / seating.cols)}-${i % seating.cols}`;
            const pid = byPos[key];
            const p = pid && byId[pid];
            if (!p) return <button key={key} onClick={() => tapSeat(key)} disabled={!edit} aria-label="Freier Platz" className={`min-h-[76px] rounded-xl border-2 border-dashed ${edit && sel ? 'border-sky-300 bg-sky-50/50' : 'border-slate-200'}`} />;
            const e = entryOf(pid);
            return (
              <button key={key} onClick={() => tapSeat(key)} className={`min-h-[76px] rounded-xl border bg-white p-1.5 flex flex-col items-center justify-center gap-1 transition active:scale-[.98] ${sel === pid ? 'ring-4 ring-sky-300 border-sky-500' : 'border-slate-200 hover:border-sky-300'}`}>
                <span className={`h-9 min-w-[36px] px-1 rounded-lg border-2 flex items-center justify-center font-mono font-bold ${e.grade === 'fehlt' ? 'text-[10px]' : 'text-lg'} ${LESSON_STYLE[e.grade]}`}>{e.grade}</span>
                <span className={`text-xs font-semibold leading-tight text-center line-clamp-2 ${e.grade === 'fehlt' ? 'text-slate-400' : 'text-slate-800'}`}>{p.name}</span>
              </button>
            );
          })}
        </div>
        <div className="mx-auto mt-2 w-1/2 min-w-[160px] rounded-lg bg-slate-700 text-white text-xs text-center py-1">Tafel</div>
      </div>
    </div>
  );
}

export function LessonTab({ state, update, notify, course, pupils, tagsById, goTab }) {
  const [openSid, setOpenSid] = useState(null);
  const [justSaved, setJustSaved] = useState(false);
  const viewKey = `lernkompass.view.${course.id}`;
  const [view, setViewRaw] = useState(() => { try { return localStorage.getItem(viewKey) || 'liste'; } catch (e) { return 'liste'; } });
  const setView = (v) => { setViewRaw(v); try { localStorage.setItem(viewKey, v); } catch (e) { /* egal */ } };
  const upd = useCourseUpdate(update, course);
  if (!pupils.length) return <EmptyState icon={<Users />} title={`${course.name} hat noch keine Schüler`} text="Füge Schüler einzeln, per Liste oder aus einem anderen Kurs hinzu." action={<button className={btnPrimary} onClick={() => goTab('kurs')}><Plus size={18} />Schüler hinzufügen</button>} />;

  const ids = pupils.map((p) => p.id);
  const draft = course.draft || L.newDraft(ids);
  const entryOf = (pid) => draft.entries[pid] || L.emptyEntry();
  const setDraft = (fn) => upd((c) => { if (!c.draft) c.draft = L.newDraft(c.studentIds); fn(c.draft); });
  const setEntry = (pid, fn) => setDraft((d) => { if (!d.entries[pid]) d.entries[pid] = L.emptyEntry(); fn(d.entries[pid]); });

  const lessons = [...course.lessons].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const sameDay = !draft.id && lessons.find((l) => l.date === draft.date);
  const counts = { pos: 0, neg: 0, neutral: 0, fehlt: 0 };
  ids.forEach((id) => {
    const g = entryOf(id).grade;
    if (g === '++' || g === '+') counts.pos++; else if (g === '-' || g === '--') counts.neg++; else if (g === 'fehlt') counts.fehlt++; else counts.neutral++;
  });

  const finish = () => {
    upd((c) => {
      const d = c.draft || L.newDraft(c.studentIds);
      const entries = {};
      c.studentIds.forEach((id) => { entries[id] = d.entries[id] || L.emptyEntry(); });
      const lesson = { id: d.id || L.uid(), date: d.date, topic: (d.topic || '').trim(), entries };
      const i = c.lessons.findIndex((l) => l.id === lesson.id);
      if (i >= 0) c.lessons[i] = { ...lesson, half: L.itemHalf(c.lessons[i]) }; else c.lessons.push({ ...lesson, half: L.courseHalf(c) });
      c.draft = null;
    });
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1800);
    notify(draft.id ? `Stunde vom ${L.fmtDate(draft.date)} aktualisiert` : `Stunde vom ${L.fmtDate(draft.date)} gespeichert`);
  };
  const editLesson = (l) => {
    upd((c) => {
      const entries = structuredClone(l.entries);
      c.studentIds.forEach((id) => { if (!entries[id]) entries[id] = L.emptyEntry(); });
      c.draft = { id: l.id, date: l.date, topic: l.topic || '', entries };
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    notify(`Stunde vom ${L.fmtDate(l.date)} zum Bearbeiten geöffnet`);
  };
  const idx = pupils.findIndex((p) => p.id === openSid);
  const open = idx >= 0 ? pupils[idx] : null;

  return (
    <div className="space-y-6">
      <section className={`${card} p-4 sm:p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">{draft.id ? 'Stunde bearbeiten' : 'Stunde bewerten'}</h1>
            <p className="text-slate-500 text-sm">Alle stehen auf <b className="font-mono">o</b>. Tippe nur an, wer auffällt.</p>
          </div>
          {draft.id && (
            <div className="flex gap-2">
              <ActionButton icon={<Trash2 size={17} />} onConfirm={() => { const d = draft; upd((c) => { c.lessons = c.lessons.filter((x) => x.id !== d.id); c.draft = null; }); notify(`Stunde vom ${L.fmtDate(d.date)} gelöscht`); }}>Löschen</ActionButton>
              <button className={btnGhost} onClick={() => upd((c) => { c.draft = null; })}><X size={18} />Schließen</button>
            </div>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-3">
          <div>
            <label className={label} htmlFor="lesson-date">Datum</label>
            <input id="lesson-date" type="date" className={input} value={draft.date} onChange={(e) => setDraft((d) => { d.date = e.target.value || L.todayISO(); })} />
          </div>
          <div>
            <label className={label} htmlFor="lesson-topic">Stundenthema (optional)</label>
            <input id="lesson-topic" className={input} placeholder="z. B. Lineare Gleichungssysteme" value={draft.topic} onChange={(e) => { const v = e.target.value; setDraft((d) => { d.topic = v; }); }} />
          </div>
        </div>
        {sameDay && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm rounded-xl bg-sky-50 text-sky-900 px-3 py-2">
            <History size={16} />Für den {L.fmtDate(draft.date)} gibt es schon eine Stunde{sameDay.topic ? ` („${sameDay.topic}“)` : ''}. Speichern legt eine weitere an.
            <button className="underline font-medium min-h-[44px]" onClick={() => editLesson(sameDay)}>Vorhandene öffnen</button>
          </div>
        )}
      </section>

      <section>
        <div className="flex flex-wrap items-center gap-2 mb-3 text-sm">
          <span className="text-slate-500 tabular-nums"><b className="font-semibold text-slate-700">{pupils.length} Schüler</b> · {counts.pos} positiv · {counts.neg} negativ · {counts.fehlt} fehlt</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <Segmented value={view} onChange={setView} options={[['liste', 'Liste'], ['sitzplan', 'Sitzplan']]} small />
        </div>
        {view === 'sitzplan' ? <SeatPlan course={course} pupils={pupils} entryOf={entryOf} onOpen={setOpenSid} upd={upd} /> : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {pupils.map((p) => {
            const e = entryOf(p.id);
            const changed = e.grade !== 'o' || e.tags.length || e.note;
            const tl = e.tags.filter((t) => tagsById[t]);
            return (
              <button key={p.id} onClick={() => setOpenSid(p.id)} className={`text-left ${card} p-3 min-h-[92px] flex items-center gap-3 hover:border-sky-300 active:scale-[.99] transition ${changed ? 'ring-1 ring-sky-200' : ''}`}>
                <span className={`h-14 w-14 shrink-0 rounded-2xl border-2 flex items-center justify-center font-mono font-bold ${e.grade === 'fehlt' ? 'text-xs' : 'text-2xl'} ${LESSON_STYLE[e.grade]}`}>{e.grade}</span>
                <span className="min-w-0 flex-1">
                  <span className={`block font-semibold truncate ${e.grade === 'fehlt' ? 'text-slate-400' : 'text-slate-800'}`}>{p.name}<PupilBadges pupil={p} className="ml-1.5" /></span>
                  <span className="mt-1 flex flex-wrap gap-1 items-center">
                    {tl.slice(0, 3).map((t) => <span key={t} className={`h-2 w-2 rounded-full ${CHIP[tagsById[t].cat].dot}`} />)}
                    {tl.length > 0 && <span className="text-[11px] text-slate-500 leading-tight line-clamp-2">{tl.map((t) => tagsById[t].label).join(', ')}</span>}
                    {e.note && <span className="text-[11px] text-slate-400 leading-none">· Notiz</span>}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        )}
      </section>

      <div className="sticky bottom-[calc(70px+env(safe-area-inset-bottom,0px))] md:bottom-4 z-20 flex justify-center">
        <button onClick={finish} className={`${btn} min-h-[56px] px-6 text-base shadow-lg ${justSaved ? 'bg-emerald-600 text-white' : 'bg-sky-800 text-white hover:bg-sky-900'}`}>
          {justSaved ? <><Check size={22} className="pop" />Gespeichert</> : <><Save size={20} />{draft.id ? 'Änderungen speichern' : 'Stunde abschließen & speichern'}</>}
        </button>
      </div>

      <section>
        <h2 className="font-display text-lg font-semibold text-slate-900 mb-2 flex items-center gap-2"><History size={18} className="text-slate-400" />Bewertete Stunden <span className="text-slate-400 font-normal tabular-nums">({lessons.length})</span></h2>
        {lessons.length === 0 ? <p className="text-slate-500 text-sm">Noch keine Stunde gespeichert.</p> : (
          <ul className={`${card} divide-y divide-slate-100`}>
            {lessons.map((l) => {
              let p = 0, n = 0, f = 0;
              Object.values(l.entries).forEach((e) => { if (e.grade === '++' || e.grade === '+') p++; else if (e.grade === '-' || e.grade === '--') n++; else if (e.grade === 'fehlt') f++; });
              return (
                <li key={l.id}>
                  <button onClick={() => editLesson(l)} className={`w-full text-left flex items-center gap-3 px-4 py-2.5 min-h-[56px] hover:bg-slate-50 ${draft.id === l.id ? 'bg-sky-50' : ''}`} aria-label={`Stunde vom ${L.fmtDate(l.date)} bearbeiten`}>
                  <div className="w-24 shrink-0"><div className="font-semibold tabular-nums">{L.fmtDate(l.date)}</div><div className="text-xs text-slate-400">{L.weekday(l.date)}</div></div>
                  <div className="flex-1 min-w-[140px]">
                    <div className="text-slate-700 truncate">{l.topic || <span className="text-slate-400">Ohne Thema</span>}</div>
                    <div className="text-xs text-slate-500 tabular-nums">{p} positiv · {n} negativ · {f} fehlt</div>
                  </div>
                  <ChevronRight size={18} className="text-slate-300 shrink-0" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {open && (
        <GradeSheet student={open} entry={entryOf(open.id)} tags={state.tags} onClose={() => setOpenSid(null)}
          onChange={(fn) => setEntry(open.id, fn)}
          onPrev={idx > 0 ? () => setOpenSid(pupils[idx - 1].id) : null}
          onNext={idx < pupils.length - 1 ? () => setOpenSid(pupils[idx + 1].id) : null}
          pos={`${idx + 1} / ${pupils.length}`} />
      )}
    </div>
  );
}

// Art des Fehlens: entschuldigt (ohne Wertung), unentschuldigt (zählt als 6), Schulveranstaltung (keine Fehlzeit)
export function AbsenceChoice({ value, onChange, compact }) {
  const tone = { e: 'bg-slate-600 text-white border-slate-600', u: 'bg-rose-600 text-white border-rose-600', s: 'bg-sky-700 text-white border-sky-700' };
  return (
    <div className={compact ? '' : 'mt-3'}>
      {!compact && <div className={label}>Fehlt</div>}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Art des Fehlens">
        {L.ABSENCE_TYPES.map(([k, t]) => (
          <button key={k} type="button" aria-pressed={value === k} onClick={() => value !== k && onChange(k)}
            className={`min-h-[40px] px-3 rounded-full border text-sm font-medium transition ${value === k ? tone[k] : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'}`}>
            {value === k && <Check size={14} className="inline -mt-0.5 mr-1" />}{t}
          </button>
        ))}
      </div>
      {!compact && <p className="mt-1.5 text-xs text-slate-500">{value === 'u' ? 'Zählt in der Mitarbeit als ungenügend (6).' : value === 's' ? 'Keine Fehlzeit, ohne Wertung.' : 'Ohne Wertung.'}</p>}
    </div>
  );
}

function GradeSheet({ student, entry, tags, onClose, onChange, onPrev, onNext, pos }) {
  return (
    <Modal open onClose={onClose} title={<span className="flex items-baseline gap-2">{student.name}<span className="text-sm font-normal text-slate-400 tabular-nums">{pos}</span></span>}
      footer={
        <div className="flex items-center gap-2">
          <button className={btnGhost} onClick={onPrev} disabled={!onPrev} aria-label="Vorheriger Schüler"><ChevronLeft size={20} /></button>
          <button className={`${btnGhost} flex-1`} onClick={onNext || onClose}>{onNext ? <>Nächster<ChevronRight size={20} /></> : 'Letzter Schüler'}</button>
          <button className={`${btnPrimary} flex-1`} onClick={onClose}><Check size={20} />Fertig</button>
        </div>
      }>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {L.LESSON_GRADES.map((g) => {
          const on = entry.grade === g.key;
          return (
            <button key={g.key} onClick={() => onChange((e) => { e.grade = g.key; })}
              className={`rounded-2xl border-2 min-h-[72px] flex flex-col items-center justify-center transition active:scale-95 ${on ? LESSON_BTN_ACTIVE[g.key] : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'}`}>
              <span className={`font-mono font-bold ${g.key === 'fehlt' ? 'text-base' : 'text-2xl'}`}>{g.label}</span>
              <span className={`text-[11px] ${on ? 'opacity-90' : 'text-slate-400'}`}>{g.value ? g.value.toFixed(1).replace('.', ',') : 'ohne Wertung'}</span>
            </button>
          );
        })}
      </div>
      {entry.grade === 'fehlt' && <AbsenceChoice value={L.absenceOf(entry)} onChange={(a) => onChange((e) => { e.absence = a; })} />}
      <div className="mt-5 space-y-3">
        {['pos', 'orga', 'stoer'].map((cat) => {
          const list = tags.filter((t) => t.cat === cat);
          if (!list.length) return null;
          return (
            <div key={cat}>
              <div className={label}>{L.TAG_CATS[cat].label}</div>
              <div className="flex flex-wrap gap-2">
                {list.map((t) => {
                  const on = entry.tags.includes(t.id);
                  return (
                    <button key={t.id} aria-pressed={on} onClick={() => onChange((e) => { e.tags = on ? e.tags.filter((x) => x !== t.id) : [...e.tags, t.id]; })}
                      className={`min-h-[44px] px-3.5 rounded-full border text-sm font-medium transition active:scale-95 ${on ? CHIP[cat].on : CHIP[cat].off}`}>
                      {on && <Check size={14} className="inline -mt-0.5 mr-1" />}{t.label}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-5">
        <label className={label} htmlFor="entry-note">Notiz (optional)</label>
        <textarea id="entry-note" rows={2} className={`${input} py-2`} placeholder="Kurze Beobachtung" value={entry.note} onChange={(e) => { const v = e.target.value; onChange((x) => { x.note = v; }); }} />
      </div>
    </Modal>
  );
}

/* ---------- Notenbuch ---------- */

function GradeCell({ value, onCommit, id, disabled, label }) {
  const [text, setText] = useState(value == null ? '' : L.fmtGrade(value));
  const [bad, setBad] = useState(false);
  useEffect(() => { setText(value == null ? '' : L.fmtGrade(value)); setBad(false); }, [value]);
  const commit = () => {
    const r = L.parseGrade(text);
    if (!r.ok) { setBad(true); return; }
    setBad(false);
    if (r.value !== value) onCommit(r.value);
    setText(r.value == null ? '' : L.fmtGrade(r.value));
  };
  return (
    <input id={id} aria-label={label} inputMode="decimal" data-grade autoComplete="off" value={text} placeholder="–" disabled={disabled}
      onChange={(e) => { setText(e.target.value); setBad(false); }} onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault(); commit();
          const all = [...document.querySelectorAll(`input[data-col="${e.currentTarget.dataset.col}"]`)];
          const i = all.indexOf(e.currentTarget);
          if (all[i + 1]) all[i + 1].focus(); else e.currentTarget.blur();
        }
      }}
      data-col={id.split('__')[0]}
      title={bad ? 'Bitte eine Note von 1 bis 6 eingeben, auch 2+ oder 2-' : 'Note 1 bis 6, auch 2+ oder 2-; leer = nicht mitgeschrieben'}
      className={`w-[72px] min-h-[44px] rounded-lg border text-center font-semibold tabular-nums focus:outline-none focus:ring-4 disabled:bg-transparent disabled:border-transparent ${bad ? 'border-rose-400 bg-rose-50 text-rose-700 focus:ring-rose-100' : `border-slate-200 bg-white ${gradeTone(value)} focus:ring-sky-100 focus:border-sky-400`}`} />
  );
}

// Defizitschwelle lesen: Punkte („20“) oder Prozent („50 %“). Ergebnis Punkte, null (leer) oder false (ungültig).
function parseDeficit(raw, max) {
  const t = String(raw ?? '').trim().replace(',', '.');
  if (t === '' || !(max > 0)) return null;
  const pct = /%$/.test(t);
  const v = Number(t.replace('%', '').trim());
  if (!Number.isFinite(v) || v <= 0) return false;
  const pts = pct ? Math.round((v / 100) * max * 2) / 2 : v;
  return pts < max ? pts : false;
}

// Punkte → Noten: Liste {g, min} von der besten Note abwärts (Defizitschwelle oder Notenschlüssel)
function keySteps(maxNum, dz, prefs, course, date) {
  const key = L.getKey(prefs, course, date);
  const half = (v) => Math.ceil(v * 2 - 1e-9) / 2;
  if (dz) return L.deficitSteps(maxNum, dz, key.tendency).map((st) => ({ g: st.g, min: half(st.from) }));
  const out = [];
  for (let pts = maxNum * 2; pts >= 0; pts--) { const g = L.gradeFromPoints(pts / 2, maxNum, key); if (!out.length || out[out.length - 1].g !== g) out.push({ g, min: pts / 2 }); else out[out.length - 1].min = pts / 2; }
  return out;
}
// Ganze Noten mit Punktebereich (für Vorschau und PDF)
function keyRanges(steps, max, fine) {
  const whole = [];
  steps.forEach((st) => { const g = Math.round(st.g); const w = whole.find((x) => x.g === g); if (w) w.min = Math.min(w.min, st.min); else whole.push({ g, min: st.min }); });
  const list = fine ? steps : whole;
  return list.map((st, i) => ({ ...st, to: i === 0 ? max : list[i - 1].min - 0.5 }));
}

// Übersicht Punkte → Noten: ganze Noten mit Punktebereich, Feinabstufung (+/-) aufklappbar
function KeyPreview({ steps, max }) {
  const [fine, setFine] = useState(false);
  const num = (v) => String(v).replace('.', ',');
  const rows = keyRanges(steps, max, fine);
  return (
    <div className="sm:max-w-md rounded-xl bg-slate-50 p-3">
      <div className="text-xs font-semibold text-slate-500 mb-1.5">So werden die Punkte zu Noten</div>
      <table className="w-full text-sm tabular-nums">
        <tbody>
          {rows.map((r) => (
            <tr key={r.g} className="border-t border-slate-200/70 first:border-0">
              <td className={`py-1 pr-3 w-16 font-display text-base font-bold ${gradeTone(r.g)}`}>{L.fmtGrade(r.g)}</td>
              <td className="py-1 text-slate-700">{r.to < r.min ? '–' : r.min === r.to ? `${num(r.min)} Punkte` : `${num(r.min)} bis ${num(r.to)} Punkte`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {steps.length > 6 && <button type="button" className="mt-1 text-sm text-sky-800 underline min-h-[36px]" onClick={() => setFine(!fine)}>{fine ? 'Nur ganze Noten zeigen' : 'Mit + und - zeigen'}</button>}
    </div>
  );
}

function ExamForm({ initial, onSave, onCancel, prefs, course }) {
  const [f, setF] = useState(initial);
  const [err, setErr] = useState('');
  const maxNum = Number(String(f.maxPoints ?? '').replace(',', '.'));
  const maxOk = maxNum > 0;
  const dz = maxOk ? parseDeficit(f.deficit, maxNum) : null;
  const preview = useMemo(() => (maxOk && dz !== false ? keySteps(maxNum, dz, prefs, course, f.date) : null), [maxOk, maxNum, dz, prefs, course, f.date]);
  const submit = (e) => {
    e.preventDefault();
    const w = Number(String(f.weight).replace(',', '.'));
    if (!f.title.trim()) { setErr('Bitte einen Titel eingeben.'); return; }
    if (!(w > 0) || w > 10) { setErr('Gewicht muss eine Zahl größer 0 sein, z. B. 1 oder 0,5.'); return; }
    const mp = String(f.maxPoints ?? '').trim() === '' ? null : Number(String(f.maxPoints).replace(',', '.'));
    if (mp != null && !(mp > 0)) { setErr('Die Höchstpunktzahl muss größer 0 sein, oder das Feld bleibt leer.'); return; }
    const dz = parseDeficit(f.deficit, mp);
    if (dz === false) { setErr('Die Defizitschwelle muss kleiner als die Höchstpunktzahl sein, z. B. 20 von 40 Punkten oder 50 %.'); return; }
    onSave({ ...f, title: f.title.trim(), weight: w, maxPoints: mp, deficit: mp ? dz : null });
  };
  return (
    <form onSubmit={submit} className={`${card} p-4 sm:p-5 space-y-3`}>
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3">
        <div>
          <label className={label} htmlFor="exam-title">Titel</label>
          <input id="exam-title" className={input} autoFocus placeholder={L.hasKA(course) ? "z. B. KA 2: Prozentrechnung" : "z. B. Test 1: Optik"} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </div>
        <div>
          <span className={label}>Typ</span>
          {L.hasKA(course) ? <Segmented value={f.type} onChange={(k) => setF({ ...f, type: k })} options={[['KA', 'Klassenarbeit'], ['LZK', 'Lernzielkontrolle']]} /> : <p className="text-sm text-slate-600 min-h-[44px] flex items-center">Test / schriftliche Übung (Physik hat keine Klassenarbeiten)</p>}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:max-w-[220px]">
        <div>
          <label className={label} htmlFor="exam-date">Datum</label>
          <input id="exam-date" type="date" className={input} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value || L.todayISO() })} />
        </div>
      </div>
      <div>
        <div className={label}>Wie stark zählt die {f.type === 'KA' ? 'Arbeit' : 'LZK'}?<Help label="Was heißt das?">Im Vergleich zu den anderen {f.type === 'KA' ? 'Klassenarbeiten' : 'Lernzielkontrollen'} im Kurs. Normal heißt: alle zählen gleich. Doppelt zählt wie zwei Arbeiten, halb wie eine halbe.</Help></div>
        <Segmented value={String(Number(String(f.weight).replace(',', '.')))} onChange={(v) => setF({ ...f, weight: Number(v) })}
          options={[['1', 'normal'], ['2', 'doppelt'], ['0.5', 'halb'], ...(['1', '2', '0.5'].includes(String(Number(String(f.weight).replace(',', '.')))) ? [] : [[String(f.weight), `×${String(f.weight).replace('.', ',')}`]])]} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <div>
          <label className={label} htmlFor="exam-max">Höchstpunktzahl</label>
          <input id="exam-max" inputMode="decimal" className={input} placeholder="optional" value={f.maxPoints == null ? '' : String(f.maxPoints).replace('.', ',')} onChange={(e) => setF({ ...f, maxPoints: e.target.value })} />
        </div>
        <div>
          <div className={label}><label htmlFor="exam-deficit">Defizitschwelle</label><Help label="Was ist die Defizitschwelle?">Ab so vielen Punkten ist die Arbeit noch ausreichend (4-). Darüber verteilt die App die Noten 1 bis 4 gleichmäßig bis zur Höchstpunktzahl, darunter 5 und 6. Du kannst Punkte oder Prozent eintragen, z. B. 20 oder 50 %.</Help></div>
          <input id="exam-deficit" inputMode="decimal" className={input} placeholder="z. B. 50 %" disabled={!maxOk} value={f.deficit == null ? '' : String(f.deficit).replace('.', ',')} onChange={(e) => setF({ ...f, deficit: e.target.value })} />
        </div>
      </div>
      <p className="text-xs text-slate-500 -mt-1 sm:max-w-md">Leer lassen = Noten direkt eintragen. Mit Höchstpunktzahl trägst du Punkte ein. Ohne Defizitschwelle gilt dein Notenschlüssel aus den Einstellungen.</p>
      {maxOk && preview && <KeyPreview steps={preview} max={maxNum} />}
      {err && <p className="text-sm text-rose-700 flex items-center gap-1.5"><AlertTriangle size={16} />{err}</p>}
      <div className="flex gap-2 justify-end">
        <button type="button" className={btnGhost} onClick={onCancel}>Abbrechen</button>
        <button type="submit" className={btnPrimary}><Check size={18} />{initial.id ? 'Speichern' : 'Prüfung anlegen'}</button>
      </div>
    </form>
  );
}

function PointsCell({ points, grade, max, onCommit, id, disabled }) {
  const fmt = (v) => (v == null ? '' : String(v).replace('.', ','));
  const [text, setText] = useState(fmt(points));
  const [bad, setBad] = useState(false);
  useEffect(() => { setText(fmt(points)); setBad(false); }, [points]);
  const commit = () => {
    const r = L.parsePoints(text);
    if (!r.ok || (r.value != null && r.value > max)) { setBad(true); return; }
    setBad(false);
    if (r.value !== (points ?? null)) onCommit(r.value);
  };
  return (
    <div className="flex items-center gap-2">
      <input id={id} inputMode="decimal" autoComplete="off" value={text} placeholder="Pkt." disabled={disabled} aria-label="Punkte"
        onChange={(e) => { setText(e.target.value); setBad(false); }} onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault(); commit();
            const all = [...document.querySelectorAll(`input[data-col="${e.currentTarget.dataset.col}"]`)];
            const i = all.indexOf(e.currentTarget);
            if (all[i + 1]) all[i + 1].focus(); else e.currentTarget.blur();
          }
        }}
        data-col={id.split('__')[0]}
        title={bad ? `Bitte Punkte von 0 bis ${fmt(max)} eingeben` : `Punkte von 0 bis ${fmt(max)}`}
        className={`w-[64px] min-h-[44px] rounded-lg border text-center tabular-nums focus:outline-none focus:ring-4 disabled:bg-transparent disabled:border-transparent ${bad ? 'border-rose-400 bg-rose-50 text-rose-700 focus:ring-rose-100' : 'border-slate-200 bg-white focus:ring-sky-100 focus:border-sky-400'}`} />
      <span className={`min-w-[2.5rem] font-semibold tabular-nums ${grade == null ? 'text-slate-300' : gradeTone(grade)}`}>{grade == null ? '–' : L.fmtGrade(grade)}</span>
    </div>
  );
}

// Umschalter 1./2. Halbjahr, erst sichtbar, wenn das Halbjahreszeugnis gespeichert ist
// Übersicht einer Klassenarbeit/LZK für die Klassenleitung: echte PDF-Datei zum Speichern oder Mailen
const examKind = (ex, course) => (ex.type === 'KA' ? 'Klassenarbeit' : L.hasKA(course) ? 'Lernzielkontrolle' : 'Test');
const REMARKS = ['Bemerkungen zur Arbeit', 'Hinweise für die Klassenleitung'];
function examPdfData(ex, course, pupils, state, remarks) {
  const num = (v) => String(v).replace('.', ',');
  const sorted = L.sortByName(pupils);
  const wroteP = sorted.filter((p) => ex.grades[p.id] != null);
  const vals = wroteP.map((p) => ex.grades[p.id]);
  const counts = L.gradeCounts(vals);
  const pts = ex.maxPoints > 0;
  const dz = pts && ex.deficit > 0 && ex.deficit < ex.maxPoints ? ex.deficit : null;
  const key = pts ? keyRanges(keySteps(ex.maxPoints, dz, state.prefs, course, ex.date), ex.maxPoints, false) : null;
  return {
    kind: examKind(ex, course), title: ex.title,
    courseLine: `${course.name} ${course.subject || ''}${course.grade ? ` · Klasse ${course.grade}` : ''}${course.schoolYear ? ` · Schuljahr ${course.schoolYear}` : ''}`.replace(/·/g, '-'),
    dateLine: `geschrieben am ${L.fmtDate(ex.date)}`, stand: L.fmtDate(L.todayISO()),
    wrote: wroteP.map((p) => ({ name: p.name, grade: L.fmtGrade(ex.grades[p.id]), bad: ex.grades[p.id] >= 4.5, points: (ex.points || {})[p.id] == null ? '–' : num(ex.points[p.id]) })),
    missing: sorted.filter((p) => ex.grades[p.id] == null).map((p) => p.name),
    total: pupils.length, avg: vals.length ? L.fmtNum(vals.reduce((x, y) => x + y, 0) / vals.length) : '–', counts,
    approval: ex.type === 'KA' && L.needsApproval(counts), maxPoints: ex.maxPoints,
    keyTitle: `Notenschlüssel (${num(ex.maxPoints)} Punkte${dz ? `, Defizitschwelle ${num(dz)}` : ''})`,
    keyRows: key ? key.map((r) => ({ label: L.fmtGrade(r.g), range: r.to < r.min ? '–' : r.min === r.to ? `${num(r.min)} P.` : `${num(r.min)} – ${num(r.to)} P.` })) : null,
    remarks: REMARKS.map((label, i) => ({ label, text: (remarks[i] || '').trim() })),
  };
}
const examFileName = (ex, course) => `${examKind(ex, course)} ${ex.title} ${course.name} ${course.subject || ''}`.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim() + '.pdf';

// PDF-Baustein (jsPDF) erst laden, wenn er gebraucht wird: eigene Datei pdf.js
let pdfLib = null;
const loadPdfLib = () => pdfLib || (pdfLib = new Promise((res, rej) => {
  const sc = document.createElement('script'); sc.src = 'pdf.js';
  sc.onload = () => (window.LKPdf ? res(window.LKPdf) : rej(new Error('pdf')));
  sc.onerror = () => { pdfLib = null; rej(new Error('PDF-Baustein konnte nicht geladen werden')); };
  document.head.appendChild(sc);
}));

function ExamPdfModal({ ex, course, pupils, state, onClose, onSaveRemarks, notify, readOnly }) {
  const [remarks, setRemarks] = useState(() => [...(ex.remarks || []), '', ''].slice(0, 2));
  const [url, setUrl] = useState(null);
  const [busy, setBusy] = useState(false);
  const make = () => loadPdfLib().then((m) => m.buildExamPdf(examPdfData(ex, course, pupils, state, remarks)));
  const wide = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(min-width: 640px)').matches;
  useEffect(() => {
    if (!wide) return undefined;
    let u = null; let gone = false;
    const t = setTimeout(() => make().then((blob) => { if (gone) return; u = URL.createObjectURL(blob); setUrl(u); }), 350);
    return () => { gone = true; clearTimeout(t); if (u) setTimeout(() => URL.revokeObjectURL(u), 1000); };
  }, [remarks]);
  const keep = () => { if (!readOnly && JSON.stringify(remarks) !== JSON.stringify([...(ex.remarks || []), '', ''].slice(0, 2))) onSaveRemarks(remarks); };
  const close = () => { keep(); onClose(); };
  const name = examFileName(ex, course);
  const download = (blob) => {
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
  };
  const run = async (mail) => {
    keep(); setBusy(true);
    try {
      const blob = await make();
      const file = new File([blob], name, { type: 'application/pdf' });
      if (mail && navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: name.replace(/\.pdf$/, ''), text: `Anbei die Übersicht zur ${examKind(ex, course)} „${ex.title}“ (${course.name} ${course.subject || ''}).` }); }
        catch (e) { if (!e || e.name !== 'AbortError') { download(blob); notify('PDF gespeichert'); } }
        return;
      }
      download(blob);
      if (mail) {
        const subject = `${examKind(ex, course)} ${ex.title} – ${course.name} ${course.subject || ''}`;
        location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`Hallo,\n\nanbei die Übersicht zur ${examKind(ex, course)} „${ex.title}“.\n\nViele Grüße`)}`;
        notify('PDF liegt in „Downloads“. Bitte in der Mail anhängen.', 'info');
      } else notify('PDF gespeichert: ' + name);
    } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={close} wide title={`PDF: ${ex.title}`}
      footer={<div className="flex flex-wrap gap-2 justify-end">
        <button className={btnGhost} disabled={busy} onClick={() => run(false)}><FileDown size={18} />Speichern</button>
        <button className={btnPrimary} disabled={busy} onClick={() => run(true)}><Mail size={18} />Per Mail senden</button>
      </div>}>
      <div className="space-y-3">
        <p className="text-sm text-slate-600">Schreib hier, was die Klassenleitung wissen soll. Leere Felder bleiben im PDF frei zum Reinschreiben.</p>
        {REMARKS.map((t, i) => (
          <div key={t}>
            <label className={label} htmlFor={`rem-${i}`}>{t}</label>
            <textarea id={`rem-${i}`} rows={3} className={`${input} !h-auto py-2`} disabled={readOnly} value={remarks[i]} onChange={(e) => { const r = [...remarks]; r[i] = e.target.value; setRemarks(r); }} placeholder="optional" />
          </div>
        ))}
        {wide && (url ? <iframe title="Vorschau" src={`${url}#toolbar=0&navpanes=0&view=FitH`} className="w-full rounded-xl border border-slate-200" style={{ height: '60vh' }} />
          : <div className="h-40 flex items-center justify-center text-sm text-slate-400">Vorschau wird erstellt …</div>)}
      </div>
    </Modal>
  );
}

export function HalfSwitch({ course, half, setHalf }) {
  if (!(course.finalized && course.finalized[1])) return null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Segmented value={String(half)} onChange={(v) => setHalf(Number(v))} options={[['1', '1. Halbjahr'], ['2', '2. Halbjahr']]} />
      <span className="text-sm text-slate-500">{half === 1 ? 'Abgeschlossen. Die Zeugnisnoten sind gespeichert.' : 'Hier zählen nur Noten aus dem 2. Halbjahr.'}</span>
    </div>
  );
}

export function GradebookTab({ state, update, notify, course, pupils, readOnly, half = L.courseHalf(course), setHalf }) {
  const [form, setForm] = useState(null);
  const [pdfEx, setPdfEx] = useState(null);
  const upd = useCourseUpdate(update, course);
  const exams = [...L.inHalf(course.exams, half)].sort((a, b) => (a.type === b.type ? (a.date < b.date ? -1 : 1) : a.type === 'KA' ? -1 : 1));
  const saveExam = (ex) => {
    upd((c) => {
      const i = c.exams.findIndex((x) => x.id === ex.id);
      if (i >= 0) c.exams[i] = { ...c.exams[i], title: ex.title, type: ex.type, date: ex.date, weight: ex.weight, maxPoints: ex.maxPoints, deficit: ex.deficit, points: c.exams[i].points || {} };
      else c.exams.push({ ...ex, id: L.uid(), grades: {}, points: {}, half });
    }, (s) => L.recomputePointExams(s, course.id));
    notify(ex.id ? 'Prüfung aktualisiert' : `${ex.type === 'KA' ? 'Klassenarbeit' : 'LZK'} angelegt`);
    setForm(null);
  };
  const avgOf = (ex) => {
    const vals = pupils.map((p) => ex.grades[p.id]).filter((v) => v != null);
    return { avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null, n: vals.length };
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900">Notenbuch</h1>
          <p className="text-slate-500 text-sm">Noten wie <span className="font-mono">2</span>, <span className="font-mono">2+</span> oder <span className="font-mono">3-</span> eintippen. Leer heißt: nicht mitgeschrieben.</p>
        </div>
        {!form && !readOnly && <button className={btnPrimary} onClick={() => setForm({ id: null, title: '', type: L.hasKA(course) ? 'KA' : 'LZK', date: L.todayISO(), weight: 1 })}><Plus size={18} />Neue Prüfung</button>}
      </div>
      {pdfEx && <ExamPdfModal ex={pdfEx} course={course} pupils={pupils} state={state} notify={notify} readOnly={readOnly} onClose={() => setPdfEx(null)} onSaveRemarks={(r) => upd((c) => { const x = c.exams.find((e) => e.id === pdfEx.id); if (x) x.remarks = r; })} />}
      {setHalf && <HalfSwitch course={course} half={half} setHalf={(h) => { setForm(null); setHalf(h); }} />}
      {form && <ExamForm initial={form} prefs={state.prefs} course={course} onSave={saveExam} onCancel={() => setForm(null)} />}
      {exams.length === 0 && !form ? (
        <EmptyState icon={<BookOpen />} title="Noch keine Prüfung" text="Lege eine Klassenarbeit oder Lernzielkontrolle an und trage die Noten direkt in die Tabelle ein." />
      ) : exams.length > 0 && (
        <div className={`${card} relative overflow-x-auto`}>
          <table className="text-sm border-collapse w-full">
            <thead>
              <tr className="align-bottom">
                <th className="sticky left-0 z-10 bg-white text-left px-4 py-3 font-semibold text-slate-500 text-xs uppercase tracking-wider min-w-[140px]">Schüler</th>
                {exams.map((ex) => (
                  <th key={ex.id} className="px-2 py-3 text-left font-normal min-w-[150px] w-[180px]">
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold tracking-wide ${ex.type === 'KA' ? 'bg-sky-100 text-sky-800' : 'bg-violet-100 text-violet-800'}`}>{ex.type}</span>
                      <span className="text-xs text-slate-400 tabular-nums">{L.fmtDateShort(ex.date)}{ex.weight === 2 ? ' · zählt doppelt' : ex.weight === 0.5 ? ' · zählt halb' : ex.weight !== 1 ? ` · ×${L.fmtNum(ex.weight, 1)}` : ''}{ex.maxPoints > 0 ? ` · ${String(ex.maxPoints).replace('.', ',')} P.` : ''}{ex.deficit > 0 ? ` · DS ${String(ex.deficit).replace('.', ',')}` : ''}</span>
                    </div>
                    <div className="font-semibold text-slate-800 leading-snug line-clamp-2">{ex.title}</div>
                    <div className="flex gap-1 mt-1">
                      {!readOnly && <button className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700" onClick={() => setForm({ ...ex })} aria-label={`${ex.title} bearbeiten`}><Pencil size={16} /></button>}
                      {!readOnly && <ActionButton className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-400 hover:bg-rose-50 hover:text-rose-600" icon={<Trash2 size={16} />} onConfirm={() => { upd((c) => { c.exams = c.exams.filter((x) => x.id !== ex.id); }); notify('Prüfung gelöscht'); }}><span className="sr-only">Löschen</span></ActionButton>}
                      {pupils.some((p) => ex.grades[p.id] != null) && <button className="h-9 rounded-lg px-2 flex items-center gap-1 text-xs font-semibold text-sky-800 hover:bg-sky-50" onClick={() => setPdfEx(ex)} title="Übersicht für die Klassenleitung als PDF speichern oder mailen" aria-label={`Übersicht ${ex.title} als PDF`}><FileDown size={16} />PDF</button>}
                    </div>
                  </th>
                ))}
                <th className="w-full" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {pupils.map((p, i) => (
                <tr key={p.id} className={i % 2 ? 'bg-slate-50/60' : ''}>
                  <td className={`sticky left-0 z-10 px-4 py-1.5 font-medium text-slate-800 whitespace-nowrap ${i % 2 ? 'bg-slate-50' : 'bg-white'}`}>{p.name}<PupilBadges pupil={p} className="ml-1.5" /></td>
                  {exams.map((ex) => (
                    <td key={ex.id} className="px-2 py-1.5">
                      {ex.maxPoints > 0
                        ? <PointsCell id={`${ex.id}__${p.id}`} disabled={readOnly} max={ex.maxPoints} points={(ex.points || {})[p.id] ?? null} grade={ex.grades[p.id] ?? null}
                            onCommit={(v) => upd((c) => { const x = c.exams.find((e) => e.id === ex.id); if (!x) return; x.points = x.points || {}; if (v == null) { delete x.points[p.id]; x.grades[p.id] = null; } else { x.points[p.id] = v; x.grades[p.id] = L.examGrade(x, v, state.prefs, c); } })} />
                        : <GradeCell id={`${ex.id}__${p.id}`} disabled={readOnly} value={ex.grades[p.id] ?? null} onCommit={(v) => upd((c) => { const x = c.exams.find((e) => e.id === ex.id); if (x) x.grades[p.id] = v; })} />}
                    </td>
                  ))}
                  <td aria-hidden="true" />
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200">
                <td className="sticky left-0 z-10 bg-white px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Schnitt</td>
                {exams.map((ex) => { const a = avgOf(ex); return <td key={ex.id} className="px-2 py-3"><span className={`font-semibold tabular-nums ${gradeTone(a.avg)}`}>{L.fmtNum(a.avg)}</span> <span className="text-xs text-slate-400">({a.n}/{pupils.length})</span></td>; })}
                <td aria-hidden="true" />
              </tr>
              <tr>
                <td className="sticky left-0 z-10 bg-white px-4 pb-3 align-top text-xs font-semibold uppercase tracking-wider text-slate-500">Notenspiegel</td>
                {exams.map((ex) => {
                  const cnt = L.gradeCounts(pupils.map((p) => ex.grades[p.id]));
                  const warn = ex.type === 'KA' && L.needsApproval(cnt);
                  return (
                    <td key={ex.id} className="px-2 pb-3 align-top">
                      <div className="flex gap-1" aria-label={`Notenspiegel ${ex.title}`}>
                        {cnt.map((n, i) => (
                          <div key={i} className={`w-6 rounded-md text-center leading-tight py-0.5 ${n ? 'bg-slate-100' : 'bg-slate-50'}`}>
                            <div className="text-[10px] text-slate-400">{i + 1}</div><div className={`text-xs font-semibold tabular-nums ${n ? 'text-slate-800' : 'text-slate-300'}`}>{n}</div>
                          </div>
                        ))}
                      </div>
                      {warn && <div className="mt-1.5 text-[11px] leading-snug text-orange-800 flex gap-1"><AlertTriangle size={13} className="shrink-0 mt-px" />Mehr als ⅓ mit 5 oder 6: Schulleitung muss zustimmen.</div>}
                    </td>
                  );
                })}
                <td aria-hidden="true" />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}

/* ---------- Notenschluss ---------- */

// Elternsprechtag: alle Schüler eines Kurses auf einer Seite, mit Platz für Notizen
function ParentsSheet({ course, rows, state, half, withKA }) {
  const quarters = L.hasQuarters(course);
  const qOf = (pid) => (state.history[pid] || []).find((e) => e.id === `${pid}_${course.id}_q${half}`);
  const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const halfExams = L.inHalf(course.exams, half);
  const exams = [...halfExams.filter((x) => x.type === 'KA').sort(byDate), ...halfExams.filter((x) => x.type !== 'KA').sort(byDate)];
  const ka = exams.filter((x) => x.type === 'KA');
  const lzk = exams.filter((x) => x.type !== 'KA');
  const cell = 'p-1 text-center border-l border-slate-200';
  const tg = (v) => (v == null ? '–' : L.fmtGrade(L.tendencyReport(v)));
  return (
    <div className="print-sheet landscape">
      <div className="flex items-center gap-3 border-b border-slate-300 pb-2 mb-3">
        <img src="icons/logo.png" alt="" style={{ width: 40, height: 40 }} />
        <div className="flex-1"><div className="text-lg font-semibold">Elternsprechtag: {course.name} {course.subject}</div><div className="text-xs text-slate-600">{course.grade ? `Klasse ${course.grade} · ` : ''}{course.schoolYear} · {half}. Halbjahr · Stand {L.fmtDate(L.todayISO())}</div></div>
      </div>
      <table className="w-full border-collapse" style={{ fontSize: '8.5pt' }}>
        <thead>
          {exams.length > 0 && (
            <tr className="text-[7.5pt] uppercase tracking-wider text-slate-500">
              <th />{quarters && <th />}
              {withKA && <th colSpan={ka.length + 1} className="p-1 text-center border-l border-slate-300">Klassenarbeiten</th>}
              {lzk.length > 0 && <th colSpan={lzk.length} className="p-1 text-center border-l border-slate-300">{withKA ? 'Lernzielkontrollen' : 'Tests'}</th>}
              <th colSpan={6} />
            </tr>
          )}
          <tr className="text-left border-b-2 border-slate-400 align-bottom">
            <th className="p-1">Schüler</th>
            {quarters && <th className="p-1 text-center">Quartal</th>}
            {ka.map((x) => <th key={x.id} className={`${cell} font-semibold`} style={{ maxWidth: '18mm' }}>{x.title || 'KA'}<div className="font-normal text-[7pt] text-slate-500">{L.fmtDateShort(x.date)}</div></th>)}
            {withKA && <th className={`${cell} bg-slate-100`}>Ø</th>}
            {lzk.map((x) => <th key={x.id} className={`${cell} font-semibold`} style={{ maxWidth: '18mm' }}>{x.title || 'LZK'}<div className="font-normal text-[7pt] text-slate-500">{L.fmtDateShort(x.date)}</div></th>)}
            <th className="p-1 text-center border-l border-slate-300">SoMi</th>
            <th className="p-1 text-center">Gesamt</th>
            <th className="p-1 text-center">Gefehlt</th>
            <th className="p-1 text-center">Zu spät</th>
            <th className="p-1">Beobachtungen</th>
            <th className="p-1" style={{ width: '22%' }}>Notizen</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ pupil, r }) => {
            const q = quarters && qOf(pupil.id);
            return (
              <tr key={pupil.id} className="border-b border-slate-300 no-break align-top">
                <td className="p-1 font-semibold whitespace-nowrap">{pupil.name}{r.risk ? ' (gefährdet)' : ''}</td>
                {quarters && <td className="p-1 text-center">{q ? L.fmtGrade(q.value) : '–'}</td>}
                {ka.map((x) => <td key={x.id} className={cell}>{x.grades[pupil.id] == null ? '–' : L.fmtGrade(x.grades[pupil.id])}</td>)}
                {withKA && <td className={`${cell} bg-slate-100`}>{tg(r.kaAvg)}</td>}
                {lzk.map((x) => <td key={x.id} className={cell}>{x.grades[pupil.id] == null ? '–' : L.fmtGrade(x.grades[pupil.id])}</td>)}
                <td className="p-1 text-center border-l border-slate-300">{tg(r.somi)}</td>
                <td className="p-1 text-center font-semibold">{r.report == null ? '–' : L.fmtGrade(r.report)}</td>
                <td className="p-1 text-center">{r.missing ? `${r.missing}×` : '–'}{r.unexcused ? <div className="text-[7pt]">davon {r.unexcused} unent.</div> : null}</td>
                <td className="p-1 text-center">{r.late ? `${r.late}×` : '–'}</td>
                <td className="p-1">{r.tagList.slice(0, 4).map((t) => `${t.tag.label} (${t.n}×)`).join(', ') || '–'}</td>
                <td className="p-1" style={{ height: '13mm' }} />
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ShareSlider({ id, title, left, right, value, onChange, disabled, help }) {
  return (
    <div className="flex-1 min-w-[240px]">
      <div className={label}><label htmlFor={id}>{title}</label>{help && <Help label={`Was heißt ${title}?`}>{help}</Help>}</div>
      <div className="flex items-center justify-between text-sm mb-1">
        <span className="font-semibold text-sky-900 tabular-nums">{left} {value} %</span>
        <span className="font-semibold text-slate-600 tabular-nums">{100 - value} % {right}</span>
      </div>
      <div className="flex items-center gap-3">
        <input id={id} type="range" min="0" max="100" step="5" value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} className="flex-1 h-11 accent-sky-800" />
        <input aria-label={`${title} in Prozent`} inputMode="numeric" disabled={disabled} className={`${input} !w-[72px] text-center tabular-nums`} value={value}
          onChange={(e) => onChange(Math.max(0, Math.min(100, Number(e.target.value.replace(/\D/g, '')) || 0)))} />
      </div>
    </div>
  );
}

export const useRows = (course, pupils, tagsById, half) => useMemo(() => pupils.map((pupil) => ({ pupil, r: L.computeStudent(pupil.id, course, tagsById, half) })), [course, pupils, tagsById, half]);

export function DashboardTab({ state, update, course, pupils, tagsById, offer, openPupil, readOnly, half = L.courseHalf(course), setHalf }) {
  const [detail, setDetail] = useState(null);
  const [sort, setSort] = useState('name');
  const rows = useRows(course, pupils, tagsById, half);
  const upd = useCourseUpdate(update, course);
  const settings = course.settings || L.defaultSettings(course.subject);
  const setS = (k, v) => upd((c) => { c.settings = { ...(c.settings || L.defaultSettings(c.subject)), [k]: v }; });
  const withKA = L.hasKA(course);
  const shares = (() => { const ka = withKA ? settings.kaShare : 0; const lzk = Math.round(((100 - ka) * settings.lzkShare) / 100); return { ka, lzk, st: 100 - ka - lzk }; })();
  const sorted = [...rows].sort((a, b) => (sort === 'name' ? L.compareNames(a.pupil.name, b.pupil.name) : (a.r.total ?? 99) - (b.r.total ?? 99)));
  const riskCount = rows.filter((x) => x.r.risk).length;
  const withTotal = rows.filter((x) => x.r.total != null);
  const classAvg = withTotal.length ? withTotal.reduce((a, x) => a + x.r.total, 0) / withTotal.length : null;
  const dist = [1, 2, 3, 4, 5, 6].map((g) => rows.filter((x) => x.r.report != null && Math.round(x.r.report) === g).length);
  const maxDist = Math.max(1, ...dist);
  const [printing, setPrinting] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [weightOpen, setWeightOpen] = useState(false);
  const printList = () => {
    setPrinting(true);
    const done = () => { setPrinting(false); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => window.print(), 150);
  };
  const csvName = `Notenschluss_${course.name}_${course.subject || 'Fach'}_${L.todayISO()}.csv`.replace(/[\s/]+/g, '_');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900">Notenschluss</h1>
          <p className="text-slate-500 text-sm">Zeugnis-Vorschlag für jeden Schüler. Antippen zeigt alle Stunden und Noten.</p>
        </div>
        <button className={btnGhost} onClick={() => setExportOpen(true)}><Printer size={18} />Drucken &amp; Export</button>
      </div>
      {printing && createPortal(<ParentsSheet course={course} rows={[...rows].sort((a, b) => L.compareNames(a.pupil.name, b.pupil.name))} state={state} half={half} withKA={withKA} />, document.body)}
      {setHalf && <HalfSwitch course={course} half={half} setHalf={setHalf} />}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
        <span>Gesamtnote: {withKA ? `${shares.ka} % Klassenarbeiten · ${shares.lzk} % LZK · ${shares.st} % Stunden` : `${shares.lzk} % Tests · ${shares.st} % Stunden`}</span>
        {!readOnly && <button className="text-sky-800 font-medium underline-offset-2 hover:underline min-h-[44px]" onClick={() => setWeightOpen(true)}>Gewichtung ändern</button>}
      </div>
      <Modal open={weightOpen} onClose={() => setWeightOpen(false)} title="Gewichtung in diesem Kurs" wide
        footer={<div className="flex justify-between gap-2"><button className={btnGhost} onClick={() => { const d = L.defaultSettings(course.subject); setS('kaShare', d.kaShare); setS('lzkShare', d.lzkShare); }}>Lehrplan-Standard</button><button className={btnPrimary} onClick={() => setWeightOpen(false)}><Check size={18} />Fertig</button></div>}>
        <p className="text-sm text-slate-500 mb-3">Neue Kurse bekommen automatisch die Werte aus dem Lehrplan (Mathe 60 % Klassenarbeiten, LZK 30 % der Mitarbeit; Physik Tests 20 %). Ändere sie hier nur, wenn dieser Kurs abweichen soll.</p>
        <div className="flex h-10 w-full overflow-hidden rounded-xl text-xs font-semibold" aria-label="Anteile an der Gesamtnote">
          {[[shares.ka, 'Klassenarbeiten', 'bg-sky-800 text-white'], [shares.lzk, 'LZK', 'bg-sky-400 text-white'], [shares.st, 'Stunden', 'bg-sky-100 text-sky-900']].filter(([v]) => v > 0).map(([v, t, cls]) => (
            <div key={t} className={`${cls} flex items-center justify-center px-1 min-w-0`} style={{ width: `${v}%` }}><span className="truncate">{v >= 20 ? `${t} ${v} %` : `${v} %`}</span></div>
          ))}
        </div>
        <p className="text-xs text-slate-500 mt-1 mb-4">{withKA ? `${shares.ka} % Klassenarbeiten + ${shares.lzk} % LZK + ${shares.st} % Stundenbewertungen = 100 %` : `Physik hat keine Klassenarbeiten: ${shares.lzk} % Tests + ${shares.st} % Stundenbewertungen = 100 %`}</p>
        <div className="grid sm:grid-cols-2 gap-x-8 gap-y-4">
          {withKA && <ShareSlider id="ka-share" title="1. Klassenarbeiten oder Mitarbeit?" help="Teilt die Gesamtnote auf: Klassenarbeiten auf der einen Seite, Sonstige Mitarbeit (LZK und Stunden) auf der anderen. Zusammen immer 100 %." left="Klassenarbeiten" right="Sonst. Mitarbeit" value={settings.kaShare} disabled={readOnly} onChange={(v) => setS('kaShare', v)} />}
          <ShareSlider id="lzk-share" title={withKA ? '2. Innerhalb der Mitarbeit' : 'Innerhalb der Mitarbeit'} help="Teilt nur die Sonstige Mitarbeit auf: Lernzielkontrollen auf der einen Seite, deine Stundenbewertungen auf der anderen. Zusammen immer 100 % der Mitarbeit." left={withKA ? 'LZK' : 'Tests'} right="Stunden" value={settings.lzkShare} disabled={readOnly} onChange={(v) => setS('lzkShare', v)} />
        </div>
        <p className="mt-3 text-xs text-slate-500 leading-relaxed">Fehlt ein Teil (zum Beispiel noch keine LZK), zählen die anderen entsprechend mehr. Zeugnis-Vorschlag mit Tendenz: zum Beispiel 2,6 → 3+, 3,0 → 3, 3,4 → 3-. Laut Lehrplan zählt am Ende die Gesamtentwicklung, nicht nur der Rechenwert.</p>
      </Modal>
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={`${card} p-4`}><div className={label}>Kursschnitt</div><div className={`font-display text-3xl font-semibold tabular-nums ${gradeTone(classAvg)}`}>{L.fmtNum(classAvg)}</div></div>
        <div className={`${card} p-4`}><div className={label}>Gefährdet<Help label="Was heißt gefährdet?">Der Gesamtschnitt entspricht 4- oder schlechter (ab 4,17).</Help></div><div className={`font-display text-3xl font-semibold tabular-nums ${riskCount ? 'text-orange-700' : 'text-slate-800'}`}>{riskCount}</div></div>
        <div className={`${card} p-4 col-span-2`}>
          <div className={label}>Verteilung Zeugnis-Vorschlag</div>
          <div className="flex items-end gap-2 h-[52px]">
            {dist.map((n, i) => (
              <div key={i} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
                <div className="w-full rounded-t-md bg-sky-200" style={{ height: `${(n / maxDist) * 32 + (n ? 4 : 1)}px` }} title={`${n}× Note ${i + 1}`} />
                <div className="text-[11px] text-slate-500 tabular-nums leading-none">{i + 1}<span className="text-slate-400"> ·{n}</span></div>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className={`${card} relative overflow-x-auto`}>
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-slate-500 border-b border-slate-100">
              <th className="px-4 py-3 font-semibold"><button className="inline-flex items-center gap-1 min-h-[32px] uppercase tracking-wider font-semibold whitespace-nowrap" onClick={() => setSort(sort === 'name' ? 'total' : 'name')}>Schüler <span className="normal-case tracking-normal font-normal text-sky-700">({sort === 'name' ? 'A–Z' : 'nach Note'})</span></button></th>
              <th className="px-3 py-3 font-semibold text-right">Gesamt</th>
              <th className="px-3 py-3 font-semibold text-center">Zeugnis<Help label="Was heißt Zeugnis?">Vorschlag für die Zeugnisnote mit Tendenz, aus dem Gesamtschnitt gerundet (2,6 → 3+, 3,4 → 3-). Festgelegt wird sie unter „Kurs verwalten“ beim Halbjahreszeugnis oder Schuljahresabschluss.</Help></th>
              <th className="px-3 py-3 font-semibold text-center">Tendenz</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {sorted.map(({ pupil, r }) => (
              <tr key={pupil.id} onClick={() => setDetail(pupil.id)} className={`cursor-pointer border-b border-slate-50 last:border-0 hover:bg-sky-50/60 ${r.risk ? 'bg-orange-50/60' : ''}`}>
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-2 min-h-[32px]">
                    <span className="font-semibold text-slate-800 whitespace-nowrap">{pupil.name}</span>
                    {r.risk && <span className="rounded-full bg-orange-100 text-orange-800 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap">Gefährdet</span>}
                    {r.absent && <span className="rounded-full bg-slate-100 text-slate-600 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap">oft gefehlt</span>}
                  </div>
                </td>
                <td className={`px-3 py-2.5 text-right tabular-nums font-bold text-base ${gradeTone(r.total)}`}>{L.fmtNum(r.total)}</td>
                <td className="px-3 py-2.5 text-center">{r.report != null ? <span className={`inline-flex h-9 min-w-[2.5rem] px-1.5 items-center justify-center rounded-xl border-2 font-display font-bold text-lg ${r.risk ? 'border-orange-300 bg-white text-orange-800' : 'border-slate-200 bg-white text-slate-800'}`}>{L.fmtGrade(r.report)}</span> : <span className="text-slate-300">–</span>}</td>
                <td className="px-3 py-2.5 text-center"><TrendIcon trend={r.trend} /></td>
                <td className="pr-3 text-right"><ChevronRight size={18} className="text-slate-300 inline" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
        <span className="inline-flex items-center gap-1"><TrendingUp size={14} className="text-emerald-700" />steigend</span>
        <span className="inline-flex items-center gap-1"><ArrowRight size={14} className="text-slate-400" />konstant</span>
        <span className="inline-flex items-center gap-1"><TrendingDown size={14} className="text-rose-600" />fallend</span>
        <span>Tendenz: erste gegen zweite Hälfte der Stundenbewertungen. Gefährdet: 4- oder schlechter. Schüler antippen für SoMi, Klassenarbeiten, Fehlstunden und Beobachtungen.</span>
      </p>
      <Modal open={exportOpen} onClose={() => setExportOpen(false)} title="Drucken & Export">
        <div className="grid gap-2">
          <button className={`${btnGhost} !justify-start`} onClick={() => { setExportOpen(false); printList(); }}><Printer size={18} />Elternsprechtag-Liste drucken oder als PDF</button>
          <button className={`${btnGhost} !justify-start`} onClick={() => { setExportOpen(false); offer(csvName, L.buildCSV(sorted)); }}><FileSpreadsheet size={18} />Tabelle für Excel (CSV)</button>
        </div>
      </Modal>
      {detail && <StudentDetail pid={detail} onClose={() => setDetail(null)} rows={rows} course={course} tagsById={tagsById} openPupil={openPupil} half={half} />}
    </div>
  );
}

function StudentDetail({ pid, onClose, rows, course, tagsById, openPupil, half }) {
  const row = rows.find((x) => x.pupil.id === pid);
  if (!row) return null;
  const { pupil, r } = row;
  const items = [
    ...L.inHalf(course.lessons, half).filter((l) => l.entries[pid]).map((l) => ({ kind: 'lesson', date: l.date, l, e: l.entries[pid] })),
    ...L.inHalf(course.exams, half).map((x) => ({ kind: 'exam', date: x.date, x, v: x.grades[pid] ?? null })),
  ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const stats = [['Stunden Ø', r.lessonAvg], ['LZK Ø', r.lzkAvg], ['SoMi', r.somi], ['Schriftlich', r.kaAvg], ['Gesamt', r.total]];
  return (
    <Modal open onClose={onClose} wide title={<span className="flex items-center gap-2">{pupil.name}<span className="text-sm font-normal text-slate-400">{course.name} · {course.subject}</span></span>}
      footer={<div className="flex justify-end"><button className={btnGhost} onClick={() => { onClose(); openPupil(pid); }}><FolderOpen size={18} />Schülerakte (alle Jahre)</button></div>}>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {stats.map(([k, v]) => (
          <div key={k} className="rounded-xl bg-slate-50 px-3 py-2"><div className="text-[11px] uppercase tracking-wider text-slate-500">{k}</div><div className={`font-display text-xl font-semibold tabular-nums ${gradeTone(v)}`}>{L.fmtNum(v)}</div></div>
        ))}
        <div className={`rounded-xl px-3 py-2 ${r.risk ? 'bg-orange-50' : 'bg-sky-50'}`}><div className="text-[11px] uppercase tracking-wider text-slate-500">Zeugnis</div><div className="font-display text-xl font-semibold text-slate-900 flex items-center gap-2">{r.report == null ? '–' : L.fmtGrade(r.report)}<TrendIcon trend={r.trend} /></div></div>
      </div>
      {r.risk && <p className="mt-2 text-sm text-orange-800 flex items-center gap-1.5"><AlertTriangle size={16} />Gefährdet: Der Schnitt entspricht 4- oder schlechter.</p>}
      <p className="mt-2 text-sm text-slate-600">Gefehlt: {r.missing ? `${r.missing}× in ${r.lessonCount + r.missing - r.unexcused} Stunden${r.unexcused ? `, davon ${r.unexcused}× unentschuldigt (zählt 6)` : ''}` : 'nie'}{r.absent ? ' (oft)' : ''} · Zu spät: {r.late ? `${r.late}×` : 'nie'}</p>
      {r.tagList.length > 0 && <div className="mt-4"><div className={label}>Beobachtungen</div><div className="flex flex-wrap gap-1.5">{r.tagList.map((t) => <TagPill key={t.tag.id} tag={t.tag} n={t.n} />)}</div></div>}
      <div className="mt-5">
        <div className={label}>Alle Stunden und Noten</div>
        {items.length === 0 && <p className="text-slate-500 text-sm">Noch keine Einträge.</p>}
        <ol className="relative border-l-2 border-slate-100 ml-2 space-y-3">
          {items.map((it, i) => (
            <li key={i} className="ml-4 relative">
              <span className={`absolute -left-[23px] top-1 h-3 w-3 rounded-full border-2 border-white ${it.kind === 'exam' ? 'bg-sky-700' : 'bg-slate-300'}`} />
              <div className="text-xs text-slate-400 tabular-nums">{L.weekday(it.date)}, {L.fmtDate(it.date)}</div>
              {it.kind === 'lesson' ? (
                <div className="flex items-start gap-3 mt-0.5">
                  <span className={`h-9 min-w-[36px] px-1 shrink-0 rounded-lg border flex items-center justify-center font-mono font-bold ${it.e.grade === 'fehlt' ? 'text-[11px]' : ''} ${LESSON_STYLE[it.e.grade]}`}>{it.e.grade}</span>
                  <div className="min-w-0">
                    <div className="text-slate-700">{it.l.topic || 'Unterrichtsstunde'}{it.e.grade === 'fehlt' && <span className={`ml-2 text-xs ${L.isUnexcused(it.e) ? 'text-rose-700 font-semibold' : 'text-slate-500'}`}>{L.ABSENCE_TYPES.find(([k]) => k === L.absenceOf(it.e))[1]}</span>}</div>
                    {(it.e.tags.length > 0 || it.e.note) && (
                      <div className="mt-1 flex flex-wrap gap-1 items-center">
                        {it.e.tags.filter((t) => tagsById[t]).map((t) => <TagPill key={t} tag={tagsById[t]} />)}
                        {it.e.note && <span className="text-sm text-slate-500 italic">„{it.e.note}“</span>}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3 mt-0.5">
                  <span className={`h-9 min-w-[36px] px-1.5 rounded-lg flex items-center justify-center text-[11px] font-bold ${it.x.type === 'KA' ? 'bg-sky-100 text-sky-800' : 'bg-violet-100 text-violet-800'}`}>{it.x.type}</span>
                  <div className="text-slate-700 flex-1 min-w-0">{it.x.title} <span className="text-xs text-slate-400">×{L.fmtNum(it.x.weight, it.x.weight % 1 ? 1 : 0)}</span></div>
                  <span className={`font-display text-lg font-semibold tabular-nums ${gradeTone(it.v)}`}>{it.v == null ? 'nicht mitgeschrieben' : L.fmtGrade(it.v)}</span>
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>
    </Modal>
  );
}

/* ---------- Kurs-Verwaltung: Stammdaten, Schüler, Halbjahr, Archiv ---------- */

function ScheduleEditor({ value, onChange, title }) {
  const set = (i, patch) => onChange(value.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  return (
    <div className="rounded-2xl bg-slate-50 p-3">
      {title || <><div className="text-sm font-semibold text-slate-700">Stundenplan (optional)</div>
      <p className="text-xs text-slate-500 mb-2">Dann zeigt die Startseite unter „Heute“, welcher Kurs gerade dran ist.</p></>}
      <div className="space-y-2">
        {value.map((e, i) => (
          <div key={i} className="flex items-center gap-2">
            <select aria-label="Wochentag" className={`${input} !w-auto`} value={e.day} onChange={(ev) => set(i, { day: Number(ev.target.value) })}>
              {[1, 2, 3, 4, 5].map((d) => <option key={d} value={d}>{L.WEEKDAYS_LONG[d]}</option>)}
            </select>
            <input aria-label="Beginn" type="time" className={`${input} !w-auto`} value={e.time} onChange={(ev) => set(i, { time: ev.target.value || '08:00' })} />
            <button type="button" className="h-11 w-11 rounded-lg flex items-center justify-center text-slate-400 hover:bg-rose-50 hover:text-rose-600" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Stunde entfernen"><X size={18} /></button>
          </div>
        ))}
      </div>
      <button type="button" className={`${btnGhost} mt-2 !text-sm`} onClick={() => { const last = value[value.length - 1]; onChange([...value, { day: last ? Math.min(5, last.day + 1) : 1, time: last ? last.time : '08:00' }]); }}><Plus size={16} />Stunde hinzufügen</button>
    </div>
  );
}

// Stundenplan für alle laufenden Kurse auf einer Seite
export function PlanModal({ state, update, notify, onClose }) {
  const active = state.courses.filter((c) => !c.archived);
  const [plan, setPlan] = useState(() => Object.fromEntries(active.map((c) => [c.id, c.schedule || []])));
  const save = () => {
    update((s) => { s.courses.forEach((c) => { if (plan[c.id]) c.schedule = plan[c.id]; }); });
    notify('Stundenplan gespeichert');
    onClose();
  };
  return (
    <Modal open onClose={onClose} title="Mein Stundenplan">
      <p className="text-sm text-slate-600 mb-3">Trag bei jedem Kurs Wochentag und Beginn der Stunde ein. Dann zeigt die Startseite unter „Heute“, welcher Kurs gerade dran ist.</p>
      <div className="space-y-3">
        {active.map((c) => (
          <ScheduleEditor key={c.id} value={plan[c.id]} onChange={(v) => setPlan({ ...plan, [c.id]: v })}
            title={<div className="font-semibold text-slate-800 mb-2">{c.name} {c.subject}</div>} />
        ))}
      </div>
      <div className="flex justify-end gap-2 mt-4">
        <button type="button" className={btnGhost} onClick={onClose}>Abbrechen</button>
        <button type="button" className={btnPrimary} onClick={save}><Check size={18} />Speichern</button>
      </div>
    </Modal>
  );
}

export function CourseForm({ initial, state, onSave, onCancel, isNew }) {
  const [f, setF] = useState(initial);
  const [fromCourse, setFromCourse] = useState('');
  const [list, setList] = useState('');
  const subjects = [...new Set(state.courses.map((c) => c.subject).filter(Boolean))];
  const submit = (e) => {
    e.preventDefault();
    if (!f.name.trim()) return;
    onSave({ ...f, name: f.name.trim(), subject: f.subject.trim() }, { fromCourse, list });
  };
  const others = state.courses.filter((c) => c.id !== initial.id);
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div><label className={label} htmlFor="cf-name">Kurs / Klasse</label><input id="cf-name" className={input} autoFocus placeholder="z. B. 7b" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><label className={label} htmlFor="cf-subject">Fach</label><input id="cf-subject" list="subjects" className={input} placeholder="Mathematik oder Physik" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} />
          <datalist id="subjects">{['Mathematik', 'Physik', ...subjects].filter((v, i, a) => a.indexOf(v) === i).map((s) => <option key={s} value={s} />)}</datalist></div>
        <div><label className={label} htmlFor="cf-grade">Jahrgang</label>
          <select id="cf-grade" className={input} value={f.grade || ''} onChange={(e) => setF({ ...f, grade: Number(e.target.value) || null })}>
            <option value="">–</option>{[5, 6, 7, 8, 9, 10, 11, 12, 13].map((g) => <option key={g} value={g}>Klasse {g}</option>)}
          </select></div>
        <div><label className={label} htmlFor="cf-year">Schuljahr</label>
          <select id="cf-year" className={input} value={f.schoolYear} onChange={(e) => setF({ ...f, schoolYear: e.target.value })}>
            {[-3, -2, -1, 0, 1].map((d) => L.shiftSchoolYear(L.currentSchoolYear(), d)).map((y) => <option key={y} value={y}>{y}</option>)}
          </select></div>
      </div>
      <ScheduleEditor value={f.schedule || []} onChange={(schedule) => setF({ ...f, schedule })} />
      {isNew && (
        <div className="rounded-2xl bg-slate-50 p-3 space-y-3">
          <div className="text-sm font-semibold text-slate-700">Schüler (optional, auch später möglich)</div>
          {others.length > 0 && (
            <div><label className={label} htmlFor="cf-from">Aus vorhandenem Kurs übernehmen</label>
              <select id="cf-from" className={input} value={fromCourse} onChange={(e) => setFromCourse(e.target.value)}>
                <option value="">Keine übernehmen</option>
                {others.map((c) => <option key={c.id} value={c.id}>{c.name} {c.subject} ({c.schoolYear}, {c.studentIds.length} Schüler){c.archived ? ' – abgeschlossen' : ''}</option>)}
              </select>
              <p className="text-xs text-slate-500 mt-1">So bleibt die Schülerakte über die Jahre verbunden, z. B. von 6b nach 7b.</p>
            </div>
          )}
          <div><label className={label} htmlFor="cf-list">Namen einfügen (einer pro Zeile)</label>
            <textarea id="cf-list" rows={3} className={`${input} py-2`} placeholder={'Anna B.\nJonas K.'} value={list} onChange={(e) => setList(e.target.value)} />
            <p className="text-xs text-slate-500 mt-1">Bekannte Namen werden automatisch mit ihrer Schülerakte verknüpft.</p></div>
        </div>
      )}
      <div className="flex gap-2 justify-end">
        <button type="button" className={btnGhost} onClick={onCancel}>Abbrechen</button>
        <button type="submit" className={btnPrimary} disabled={!f.name.trim()}><Check size={18} />{isNew ? 'Kurs anlegen' : 'Speichern'}</button>
      </div>
    </form>
  );
}

// fügt Namen hinzu und verknüpft bekannte Namen mit vorhandenen Schülerakten
export function addNamesToCourse(s, course, names) {
  const clean = names.map((n) => n.trim()).filter(Boolean);
  let added = 0, linked = 0;
  clean.forEach((name) => {
    let p = s.pupils.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (p) { if (course.studentIds.includes(p.id)) return; linked++; }
    else { p = { id: 'p' + L.uid(), name }; s.pupils.push(p); }
    course.studentIds.push(p.id); added++;
  });
  return { added, linked };
}

export function CourseAdminTab({ state, update, notify, course, pupils, tagsById, openPupil, goHome }) {
  const upd = useCourseUpdate(update, course);
  const [editing, setEditing] = useState(false);
  const [newName, setNewName] = useState('');
  const [sel, setSel] = useState(null);
  const typedNames = newName.split(/\r?\n|;|\t/).map((x) => x.trim()).filter(Boolean);
  const pick = typedNames.length === 1 ? typedNames[0].toLowerCase() : '';
  const pickList = pick ? L.sortByName(state.pupils).filter((p) => !course.studentIds.includes(p.id) && p.name.toLowerCase().includes(pick)) : [];
  const addTyped = () => {
    const n = typedNames;
    if (!n.length) return;
    const known = new Set(state.pupils.map((p) => p.name.toLowerCase()));
    update((s) => { const c = s.courses.find((x) => x.id === course.id); addNamesToCourse(s, c, n); });
    const linked = n.filter((x) => known.has(x.toLowerCase())).length;
    setNewName('');
    notify(n.length === 1 ? (linked ? `${n[0]} hinzugefügt und mit vorhandener Akte verknüpft` : `${n[0]} hinzugefügt`) : `${n.length} Schüler hinzugefügt${linked ? `, ${linked} mit vorhandener Akte verknüpft` : ''}`);
  };
  const [finalize, setFinalize] = useState(null);
  const [quarter, setQuarter] = useState(null);
  const [menu, setMenu] = useState(null);
  const others = state.courses.filter((c) => c.id !== course.id);
  const ro = course.archived;
  const fin = course.finalized || {};
  const quarters = L.hasQuarters(course);
  const qStep = (h) => ({ key: `q${h}`, title: `Quartalsnote (${L.quarterLabel(h)})`, done: fin[`q${h}`],
    text: h === 1 ? 'Nach den Herbstferien: Rückmeldung für Quartalskonferenz und Elternsprechtag speichern. Zählt nicht fürs Zeugnis.' : 'Vor den Osterferien: Rückmeldung für Quartalskonferenz und Elternsprechtag speichern. Zählt nicht fürs Zeugnis.',
    button: <button className={btnGhost} disabled={ro || !pupils.length || (h === 2 && !fin[1])} onClick={() => setQuarter(h)}>{fin[`q${h}`] ? 'Ändern' : 'Noten speichern'}</button> });
  const steps = [
    ...(quarters ? [qStep(1)] : []),
    { key: 'h1', title: 'Halbjahreszeugnis', done: fin[1], text: 'Im Januar: Zeugnisnoten prüfen und speichern. Danach zählen neue Noten fürs 2. Halbjahr.',
      button: <button className={btnGhost} disabled={ro || !pupils.length} onClick={() => setFinalize(1)}>{fin[1] ? 'Ändern' : 'Noten speichern'}</button> },
    ...(quarters ? [qStep(2)] : []),
    { key: 'end', title: 'Schuljahresende', text: 'Im Sommer: Jahreszeugnis aus den Noten des 2. Halbjahrs speichern. Danach wandert der Kurs zu „Frühere Schuljahre“ und du kannst den Kurs fürs nächste Jahr anlegen.',
      button: !ro && <button className={btnGhost} onClick={() => setMenu('archive')}><Archive size={18} />Schuljahr abschließen</button> },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900">Kurs verwalten</h1>
          <p className="text-slate-500 text-sm">{course.name} · {course.subject} · {course.grade ? `Klasse ${course.grade} · ` : ''}{course.schoolYear}</p>
        </div>
        {!ro && <button className={btnGhost} onClick={() => setEditing(true)}><Pencil size={18} />Name und Stundenplan ändern</button>}
      </div>

      {ro && (
        <div className="rounded-2xl bg-slate-100 p-4 flex flex-wrap items-center gap-3 text-sm text-slate-700">
          <Lock size={20} className="text-slate-500" />
          <span className="flex-1 min-w-[200px]">Dieser Kurs ist abgeschlossen{course.archivedAt ? ` seit ${L.fmtDate(course.archivedAt)}` : ''}. Du kannst alles ansehen, aber nichts mehr ändern.</span>
          <button className={btnGhost} onClick={() => { update((s) => L.restoreCourse(s, course.id)); notify('Kurs ist wieder auf der Startseite'); }}><ArchiveRestore size={18} />Wieder öffnen</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start [&>*]:min-w-0">
        <section className={`${card} p-4 sm:p-5`}>
          <h2 className="font-display text-lg font-semibold mb-1">Zeugnisse</h2>
          <p className="text-sm text-slate-500 mb-4">{quarters ? 'Vier Schritte pro Schuljahr.' : 'Zwei Schritte pro Schuljahr.'} Die App schlägt die Noten vor, du kannst jede ändern. Alles landet in den Schülerakten.</p>
          <ol className="space-y-2">
            {steps.map((st, i) => (
              <li key={st.key} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 px-3 py-3">
                <span className="h-8 w-8 shrink-0 rounded-full bg-sky-50 text-sky-800 font-semibold flex items-center justify-center">{i + 1}</span>
                <div className="flex-1 min-w-[160px]">
                  <div className="font-semibold">{st.title}</div>
                  <div className="text-xs text-slate-500">{st.text}</div>
                </div>
                {st.done && <span className="rounded-full bg-emerald-50 text-emerald-800 px-2 py-0.5 text-xs font-semibold"><Check size={12} className="inline -mt-0.5" /> gespeichert</span>}
                {st.button}
              </li>
            ))}
          </ol>
        </section>

        <section className={`${card} p-4 sm:p-5`}>
          <h2 className="font-display text-lg font-semibold mb-3">Schüler <span className="text-slate-400 font-normal tabular-nums">({pupils.length})</span></h2>
          <ul className="divide-y divide-slate-100 mb-4">
            {pupils.map((p) => (
              <li key={p.id}>
                <button className="w-full text-left min-h-[44px] py-1.5 flex items-center gap-2 font-medium hover:text-sky-800" onClick={() => setSel(sel === p.id ? null : p.id)} aria-expanded={sel === p.id}>
                  <span className="flex-1 min-w-0 truncate">{p.name}</span><ChevronRight size={18} className={`text-slate-300 transition ${sel === p.id ? 'rotate-90' : ''}`} />
                </button>
                {sel === p.id && (
                  <div className="flex flex-wrap gap-2 pb-2">
                    <button className={`${btnGhost} !text-sm`} onClick={() => openPupil(p.id)}><FolderOpen size={16} />Akte öffnen</button>
                    {!ro && <ActionButton className={`${btnGhost} !text-sm`} icon={<UserMinus size={16} />} onConfirm={() => { setSel(null); upd((c) => { c.studentIds = c.studentIds.filter((x) => x !== p.id); if (c.draft) delete c.draft.entries[p.id]; }); notify(`${p.name} aus dem Kurs genommen. Die Akte bleibt.`); }}>Aus dem Kurs nehmen</ActionButton>}
                  </div>
                )}
              </li>
            ))}
            {pupils.length === 0 && <li className="py-2 text-slate-500 text-sm">Noch keine Schüler.</li>}
          </ul>
          {!ro && (
            <form onSubmit={(e) => { e.preventDefault(); addTyped(); }}>
              <label className={label} htmlFor="new-student">Schüler hinzufügen</label>
              <div className="flex gap-2 items-start">
                <textarea id="new-student" rows={Math.min(6, Math.max(1, typedNames.length))} className={`${input} flex-1 py-2.5 resize-none`} placeholder="Name oder Kürzel, auch mehrere Zeilen" value={newName}
                  onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && typedNames.length <= 1) { e.preventDefault(); addTyped(); } }} />
                <button className={btnPrimary} type="submit" disabled={!typedNames.length}><Plus size={18} />{typedNames.length > 1 ? `${typedNames.length} hinzufügen` : 'Hinzufügen'}</button>
              </div>
              <p className="text-xs text-slate-500 mt-1.5">Eine Liste (ein Name pro Zeile) kannst du einfach einfügen. Kinder mit Akte werden automatisch verknüpft.</p>
              {pickList.length > 0 && (
                <ul className="mt-2 divide-y divide-slate-100 rounded-xl bg-white border border-slate-200">
                  {pickList.slice(0, 6).map((p) => {
                    const last = state.courses.filter((c) => c.studentIds.includes(p.id)).sort((x, y) => (x.schoolYear < y.schoolYear ? 1 : -1))[0];
                    return (
                      <li key={p.id}>
                        <button type="button" className="w-full text-left flex items-center gap-2 px-3 py-1.5 min-h-[48px] hover:bg-slate-50" onClick={() => { upd((c) => { if (!c.studentIds.includes(p.id)) c.studentIds.push(p.id); }); setNewName(''); notify(`${p.name} ist jetzt im Kurs`); }}>
                          <span className="flex-1 min-w-0"><span className="block font-medium truncate">{p.name}</span><span className="block text-xs text-slate-500 truncate">Vorhandene Akte{last ? ` · zuletzt ${last.name} ${last.subject} (${last.schoolYear})` : ''}</span></span>
                          <Plus size={18} className="text-sky-800 shrink-0" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </form>
          )}
        </section>
      </div>

      <Modal open={editing} onClose={() => setEditing(false)} title="Name und Stundenplan ändern">
        {editing && <CourseForm initial={{ id: course.id, name: course.name, subject: course.subject, grade: course.grade, schoolYear: course.schoolYear, schedule: course.schedule || [] }} state={state}
          onCancel={() => setEditing(false)} onSave={(f) => { upd((c) => { L.editCourse(c, f); }, (s) => L.recomputePointExams(s, course.id)); setEditing(false); notify('Kursdaten gespeichert'); }} />}
      </Modal>
      {finalize && <FinalizeModal half={finalize} course={course} pupils={pupils} tagsById={tagsById} state={state} onClose={() => setFinalize(null)}
        onConfirm={(finals, withKA, archiveAfter) => {
          applyFinalize(update, notify, course, finalize, finals, withKA, archiveAfter);
          setFinalize(null);
          if (archiveAfter) goHome();
        }} />}
      {quarter && <FinalizeModal half={quarter} quarter course={course} pupils={pupils} tagsById={tagsById} state={state} onClose={() => setQuarter(null)}
        onConfirm={(finals) => {
          update((s) => L.saveQuarter(s, course.id, quarter, finals));
          notify(`Quartalsnoten (${L.quarterLabel(quarter)}) in den Schülerakten gespeichert`);
          setQuarter(null);
        }} />}
      {menu && <CourseMenu state={state} update={update} notify={notify} course={course} tagsById={tagsById} start={menu} onClose={() => setMenu(null)} onDone={goHome} />}
    </div>
  );
}

function applyFinalize(update, notify, course, half, finals, withKA, archiveAfter) {
  update((s) => { L.finalizeHalf(s, course.id, half, finals, withKA); if (archiveAfter) L.archiveCourse(s, course.id); });
  notify(archiveAfter ? `${course.name} ${course.subject} ist abgeschlossen. Die Noten stehen in den Schülerakten.` : `Noten für ${half}. Halbjahr in den Schülerakten gespeichert`);
}

const needsYearEnd = (course) => course.studentIds.length > 0 && !(course.finalized && course.finalized[2]);

// Menü für einen Kurs: öffnen, ins Archiv legen (mit Zeugnisnoten), aus dem Archiv holen, löschen
export function CourseMenu({ state, update, notify, course, tagsById, start = 'menu', onClose, onOpen, onDone }) {
  const [step, setStep] = useState(() => (start === 'archive' ? (needsYearEnd(course) ? 'finalize' : 'archive') : start));
  const pupils = useMemo(() => L.coursePupils(state, course), [state, course]);
  const title = `${course.name} ${course.subject}`;
  const archiveNow = () => { update((s) => L.archiveCourse(s, course.id)); notify(`${title} ist abgeschlossen. Die Noten stehen in den Schülerakten.`); setStep('next'); };
  const [nextName, setNextName] = useState(() => L.nextCourseName(course.name));
  const [keep, setKeep] = useState(() => new Set(course.studentIds));
  const finish = () => { onClose(); onDone && onDone(); };
  const createNext = () => {
    const nc = L.followUpCourse(course, nextName.trim() || L.nextCourseName(course.name), [...keep]);
    update((s) => { s.courses.unshift(nc); });
    notify(`${nc.name} ${nc.subject} für ${nc.schoolYear} angelegt, mit ${nc.studentIds.length} Schülern`);
    finish();
  };
  const lastYear = Number(course.grade) >= 10;
  const del = () => { update((s) => L.deleteCourse(s, course.id)); notify(`${title} wurde gelöscht`); onClose(); onDone && onDone(); };

  if (step === 'finalize') {
    return <FinalizeModal half={2} archiveMode course={course} pupils={pupils} tagsById={tagsById} state={state} onClose={onClose}
      onConfirm={(finals) => { applyFinalize(update, notify, course, 2, finals, true, true); setStep('next'); }} />;
  }
  const Option = ({ icon, title: t, text, onClick, danger }) => (
    <button onClick={onClick} className={`w-full text-left rounded-2xl border px-4 py-3 min-h-[64px] flex items-center gap-3 transition ${danger ? 'border-rose-100 hover:bg-rose-50' : 'border-slate-200 hover:bg-sky-50/60'}`}>
      <span className={`h-10 w-10 shrink-0 rounded-xl flex items-center justify-center ${danger ? 'bg-rose-50 text-rose-600' : 'bg-sky-50 text-sky-800'}`}>{icon}</span>
      <span className="min-w-0"><span className={`block font-semibold ${danger ? 'text-rose-700' : 'text-slate-900'}`}>{t}</span><span className="block text-sm text-slate-500">{text}</span></span>
    </button>
  );
  return (
    <Modal open onClose={onClose} title={title}>
      {step === 'menu' && (
        <div className="space-y-2">
          {onOpen && <Option icon={<FolderOpen size={20} />} title="Kurs öffnen" text="Stunden bewerten und Noten ansehen" onClick={() => { onClose(); onOpen(); }} />}
          {!course.archived && <Option icon={<Pencil size={20} />} title="Name und Stundenplan ändern" text="Kursdaten bearbeiten, Unterrichtszeiten eintragen" onClick={() => setStep('edit')} />}
          {course.archived && <Option icon={<ArchiveRestore size={20} />} title="Wieder öffnen" text="Falls du ihn aus Versehen abgeschlossen hast. Er steht dann wieder oben bei deinen Kursen." onClick={() => { update((s) => L.restoreCourse(s, course.id)); notify(`${title} ist wieder auf der Startseite`); onClose(); }} />}
          <Option danger icon={<Trash2 size={20} />} title="Kurs löschen" text="Entfernt den Kurs mit allen Noten für immer." onClick={() => setStep('delete')} />
        </div>
      )}
      {step === 'edit' && (
        <CourseForm state={state} initial={{ id: course.id, name: course.name, subject: course.subject, grade: course.grade, schoolYear: course.schoolYear, schedule: course.schedule || [] }}
          onCancel={() => (start === 'menu' ? setStep('menu') : onClose())}
          onSave={(f) => { update((s) => { const c = s.courses.find((x) => x.id === course.id); if (c) { L.editCourse(c, f); L.recomputePointExams(s, c.id); } }); notify('Kursdaten gespeichert'); onClose(); }} />
      )}
      {step === 'archive' && (
        <div className="space-y-4">
          <p className="text-slate-700">Der Kurs wandert auf der Startseite nach unten zu <b>„Frühere Schuljahre“</b>. Dort kannst du ihn jederzeit öffnen und ansehen.</p>
          <ul className="text-sm text-slate-600 space-y-1.5">
            <li className="flex gap-2"><Check size={16} className="text-emerald-600 shrink-0 mt-0.5" />Zeugnis- und KA-Noten bleiben in den Schülerakten und in der Entwicklung.</li>
            <li className="flex gap-2"><Check size={16} className="text-emerald-600 shrink-0 mt-0.5" />Der Kurs ist danach nur noch lesbar.</li>
            {course.draft && <li className="flex gap-2"><AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />Die offene Stunde wird verworfen.</li>}
          </ul>
          <div className="flex flex-wrap gap-2 justify-end">
            <button className={btnGhost} onClick={() => (start === 'menu' ? setStep('menu') : onClose())}>Abbrechen</button>
            <button className={btnPrimary} onClick={archiveNow}><Archive size={18} />Schuljahr abschließen</button>
          </div>
        </div>
      )}
      {step === 'next' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-emerald-50 border border-emerald-100 p-4 text-emerald-900">
            <p className="font-semibold flex items-center gap-2"><Check size={18} />Schuljahr abgeschlossen</p>
            <p className="text-sm mt-1">Der Kurs steht jetzt unten auf der Startseite unter „Frühere Schuljahre“. Alle Noten sind in den Schülerakten.</p>
          </div>
          {lastYear ? (
            <>
              <p className="text-slate-700">Das war Klasse {course.grade}. Wer in keinem anderen Kurs mehr ist, steht in der Schülerakte jetzt unter <b>„Ehemalige Schüler“</b>. Die Akten bleiben vollständig erhalten.</p>
              <div className="flex justify-end"><button className={btnPrimary} onClick={finish}><Check size={18} />Fertig</button></div>
            </>
          ) : (
            <>
              <div>
                <p className="font-semibold text-slate-800">Unterrichtest du die Gruppe im nächsten Schuljahr weiter?</p>
                <p className="text-sm text-slate-600">Dann entsteht der neue Kurs gleich mit denselben Schülern. Die Schülerakten laufen einfach weiter.</p>
              </div>
              <div className="grid grid-cols-[1fr_auto] gap-3 items-end">
                <div><label className={label} htmlFor="next-name">Neuer Kurs</label><input id="next-name" className={input} value={nextName} onChange={(e) => setNextName(e.target.value)} /></div>
                <div className="text-sm text-slate-500 pb-3">{course.subject}{course.grade ? ` · Klasse ${Number(course.grade) + 1}` : ''} · {L.nextSchoolYear(course.schoolYear)}</div>
              </div>
              {pupils.length > 0 && (
                <div>
                  <div className={label}>Wer kommt mit? ({keep.size} von {pupils.length})</div>
                  <p className="text-xs text-slate-500 mb-2">Nimm den Haken weg bei Schülern, die nicht versetzt werden oder die Schule verlassen. Ihre Akten bleiben erhalten.</p>
                  <div className="grid grid-cols-2 gap-1 max-h-[200px] overflow-y-auto">
                    {pupils.map((p) => (
                      <label key={p.id} className="flex items-center gap-2 min-h-[40px] rounded-lg px-2 hover:bg-slate-50">
                        <input type="checkbox" className="h-5 w-5 accent-sky-800" checked={keep.has(p.id)} onChange={(e) => { const n = new Set(keep); if (e.target.checked) n.add(p.id); else n.delete(p.id); setKeep(n); }} />
                        <span className={`truncate ${keep.has(p.id) ? 'text-slate-800' : 'text-slate-400 line-through'}`}>{p.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex flex-wrap gap-2 justify-end">
                <button className={btnGhost} onClick={finish}>Nein, fertig</button>
                <button className={btnPrimary} onClick={createNext}><Plus size={18} />Ja, Kurs anlegen</button>
              </div>
            </>
          )}
        </div>
      )}
      {step === 'delete' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-rose-50 border border-rose-100 p-4 text-rose-900">
            <p className="font-semibold mb-1">Wirklich löschen?</p>
            <p className="text-sm">Der Kurs verschwindet mit allen Stunden, Klassenarbeiten und Zeugnisnoten. Schüler, die in keinem anderen Kurs sind, werden mit entfernt. Das lässt sich nicht rückgängig machen.</p>
          </div>
          {!course.archived && course.lessons.length + course.exams.length > 0 && <p className="text-sm text-slate-600">Tipp: Am Schuljahresende besser den Kurs öffnen und unter „Kurs verwalten“ auf <b>Schuljahr abschließen</b> tippen. Dann bleiben die Noten erhalten.</p>}
          <div className="flex flex-wrap gap-2 justify-end">
            <button className={btnGhost} onClick={() => (start === 'menu' ? setStep('menu') : onClose())}>Abbrechen</button>
            <button className={`${btn} bg-rose-600 text-white hover:bg-rose-700`} onClick={del}><Trash2 size={18} />Ja, endgültig löschen</button>
          </div>
        </div>
      )}
    </Modal>
  );
}

function FinalizeModal({ half, course, pupils, tagsById, state, onClose, onConfirm, archiveMode, quarter }) {
  // Jahreszeugnis ohne gespeichertes Halbjahreszeugnis: alle Noten des Kurses zählen
  const calcHalf = half === 2 && !(course.finalized && course.finalized[1]) ? null : half;
  const [finals, setFinals] = useState(() => {
    const o = {};
    pupils.forEach((p) => {
      const prev = (state.history[p.id] || []).find((e) => e.id === `${p.id}_${course.id}_${quarter ? 'q' : 'z'}${half}`);
      o[p.id] = prev ? prev.value : L.tendencyReport(L.computeStudent(p.id, course, tagsById, calcHalf).total);
    });
    return o;
  });
  const [withKA, setWithKA] = useState(true);
  const [archiveAfter, setArchiveAfter] = useState(false);
  return (
    <Modal open onClose={onClose} title={archiveMode ? `Schuljahr abschließen: ${course.name} ${course.subject}` : quarter ? `Quartalsnote (${L.quarterLabel(half)}): ${course.name} ${course.subject}` : `Halbjahreszeugnis: ${course.name} ${course.subject}`}
      footer={<div className="flex flex-wrap items-center gap-3 justify-end">
        <button className={btnGhost} onClick={onClose}>Abbrechen</button>
        <button className={btnPrimary} onClick={() => onConfirm(finals, archiveMode || withKA, archiveMode || archiveAfter)}>{archiveMode ? <><Archive size={18} />Speichern &amp; abschließen</> : <><Check size={18} />In Schülerakten speichern</>}</button>
      </div>}>
      {archiveMode ? (
        <div className="text-sm text-slate-600 mb-3 space-y-1">
          <p><b>Schritt 1:</b> Prüfe rechts die Zeugnisnoten. Die App schlägt den Schnitt{calcHalf === 2 ? ' aus dem 2. Halbjahr' : ''} mit Tendenz vor. Du kannst jede Note ändern, z. B. 2, 2+ oder 3-. Feld leer = keine Zeugnisnote für diesen Schüler.</p>
          <p><b>Schritt 2:</b> Tippe auf „Speichern &amp; abschließen“. Zeugnisnoten und Klassenarbeiten kommen in die Schülerakten, der Kurs wandert zu „Frühere Schuljahre“.</p>
          {course.draft && <p className="text-amber-700">Die offene Stunde wird dabei verworfen.</p>}
        </div>
      ) : quarter ? <p className="text-sm text-slate-600 mb-3">Rechts steht die Quartalsnote, die in der Schülerakte gespeichert wird. Die App schlägt den bisherigen Schnitt im {half}. Halbjahr mit Tendenz vor. Du kannst jede Note ändern, z. B. 2, 2+ oder 3-. Das Halbjahr läuft danach ganz normal weiter.</p>
      : <p className="text-sm text-slate-600 mb-3">Rechts steht die Zeugnisnote, die gespeichert wird. Die App schlägt den Schnitt aus dem 1. Halbjahr mit Tendenz vor. Du kannst jede Note ändern, z. B. 2, 2+ oder 3-. Feld leer = keine Zeugnisnote. Die Klassenarbeitsnoten kommen automatisch mit in die Schülerakten. Alles, was du danach einträgst, zählt fürs 2. Halbjahr.</p>}
      <div className="flex items-center gap-3 pb-1 border-b border-slate-200 text-xs font-semibold text-slate-500">
        <span className="flex-1">Schüler</span><span className="w-28 text-right">Berechneter Schnitt</span><span className="w-20 text-center">{quarter ? 'Quartalsnote' : 'Zeugnisnote'}</span>
      </div>
      <ul className="divide-y divide-slate-100">
        {pupils.map((p) => {
          const r = L.computeStudent(p.id, course, tagsById, calcHalf);
          return (
            <li key={p.id} className="py-2 flex items-center gap-3">
              <span className="flex-1 font-medium min-w-0 truncate">{p.name}</span>
              <span className={`w-28 text-right text-sm tabular-nums ${r.total == null ? 'text-slate-400' : gradeTone(r.total)}`}>{r.total == null ? 'noch keine Noten' : L.fmtNum(r.total)}</span>
              <span className="w-20 flex justify-center"><GradeCell id={`zeugnis__${p.id}`} label={`Zeugnisnote ${p.name}`} value={finals[p.id] ?? null} onCommit={(v) => setFinals((f) => ({ ...f, [p.id]: v }))} /></span>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}
