import React, { useState } from 'react';
import { ChevronRight, Pencil, Check, Clock, UserX, CalendarCheck } from 'lucide-react';
import * as L from './logic.js';
import { Modal, btnGhost, btnPrimary, gradeTone, PupilBadges } from './ui.jsx';
import { AbsenceChoice } from './course.jsx';

const byName = (state, ids) => L.sortByName(state.pupils.filter((p) => ids.includes(p.id)));
const courseTitle = (c) => `${c.name} ${c.subject || ''}`.trim();

/* ---------- Schülerliste eines Kurses: Name antippen → Schülerakte ---------- */
export function CourseStudentsModal({ state, course, tagsById, openPupil, onClose }) {
  const pupils = byName(state, course.studentIds);
  return (
    <Modal open onClose={onClose} title={`Schüler · ${courseTitle(course)}`}>
      <p className="text-sm text-slate-500 mb-3">{pupils.length} Schüler · Name antippen öffnet die Schülerakte.</p>
      {pupils.length === 0 ? <p className="text-slate-500 text-sm">Noch keine Schüler im Kurs.</p> : (
        <ul className="divide-y divide-slate-100 -mx-2">
          {pupils.map((p, i) => {
            const r = L.computeStudent(p.id, course, tagsById);
            const a = L.attendance(course, p.id);
            return (
              <li key={p.id}>
                <button onClick={() => openPupil(p.id)} className="w-full text-left flex items-center gap-3 px-2 py-2 min-h-[52px] rounded-xl hover:bg-slate-50">
                  <span className="w-6 text-right text-xs text-slate-400 tabular-nums">{i + 1}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-semibold text-slate-800 truncate">{p.name}<PupilBadges pupil={p} className="ml-1.5" /></span>
                    {(a.absent.length > 0 || a.late.length > 0) && (
                      <span className="block text-xs text-slate-500">
                        {a.absent.length > 0 && `${a.absent.length}× gefehlt${a.unexcused.length ? ` (${a.unexcused.length}× unentsch.)` : ''}`}{a.absent.length > 0 && a.late.length > 0 && ' · '}{a.late.length > 0 && `${a.late.length}× zu spät`}
                      </span>
                    )}
                  </span>
                  <span className={`font-semibold tabular-nums ${gradeTone(r.total)}`}>{L.fmtNum(r.total)}</span>
                  <ChevronRight size={18} className="text-slate-300 shrink-0" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}

/* ---------- Stundenübersicht wie im Klassenbuch ---------- */
const STATUS = [['da', 'da'], ['spaet', 'zu spät'], ['fehlt', 'fehlt']];
const STATUS_ON = { da: 'bg-white text-slate-800 shadow-sm', spaet: 'bg-amber-400 text-amber-950 shadow-sm', fehlt: 'bg-slate-600 text-white shadow-sm' };

export function CourseLessonsModal({ state, update, notify, course, onClose, readOnly }) {
  const [editId, setEditId] = useState(null);
  const lessons = [...course.lessons].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const pupils = byName(state, course.studentIds);
  const nameOf = Object.fromEntries(state.pupils.map((p) => [p.id, p.name]));
  const editing = lessons.find((l) => l.id === editId);

  const setStatus = (lessonId, pid, status, absence) => {
    update((s) => {
      const c = s.courses.find((x) => x.id === course.id);
      if (!c) return;
      const l = c.lessons.find((x) => x.id === lessonId);
      if (l) L.setPresence(l, pid, status, absence);
      // Ist dieselbe Stunde gerade zum Bearbeiten offen, dort genauso ändern
      if (c.draft && c.draft.id === lessonId) L.setPresence(c.draft, pid, status, absence);
    });
  };

  const names = (l, pidsOf) => L.sortByName(pidsOf.map((id) => ({ id, name: nameOf[id] || '?' })))
    .map((p, i) => <React.Fragment key={p.id}>{i > 0 && ', '}{p.name}{L.isUnexcused(l.entries[p.id]) && <span className="text-rose-700 text-xs font-semibold"> (unentsch.)</span>}</React.Fragment>);

  return (
    <Modal open onClose={onClose} wide title={`Stunden · ${courseTitle(course)}`}>
      {editing ? (
        <div>
          <div className="mb-3">
            <div className="font-semibold text-slate-900">{L.weekday(editing.date)}, {L.fmtDate(editing.date)}</div>
            <div className="text-sm text-slate-500">{editing.topic || 'Ohne Thema'}</div>
            <p className="text-sm text-slate-500 mt-2">Tippe an, wer da war, zu spät kam oder gefehlt hat. Bei „fehlt“ wählst du die Art: <b>entschuldigt</b> (ohne Wertung), <b>unentschuldigt</b> (zählt als 6) oder <b>Schulveranstaltung</b> (keine Fehlzeit, ohne Wertung). Wer auf „da“ gesetzt wird, zählt als unauffällig (o).</p>
          </div>
          <ul className="divide-y divide-slate-100">
            {pupils.map((p) => {
              const cur = L.presenceOf(editing.entries[p.id]);
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-2 py-2">
                  <span className="flex-1 min-w-[140px] font-medium text-slate-800">{p.name}</span>
                  <span className="inline-flex gap-1 bg-slate-100 rounded-xl p-1" role="group" aria-label={`Anwesenheit ${p.name}`}>
                    {STATUS.map(([k, t]) => (
                      <button key={k} type="button" aria-pressed={cur === k} onClick={() => cur !== k && setStatus(editing.id, p.id, k)}
                        className={`min-h-[38px] px-3 rounded-lg text-sm font-medium transition ${cur === k ? STATUS_ON[k] : 'text-slate-500 hover:text-slate-800'}`}>{t}</button>
                    ))}
                  </span>
                  {cur === 'fehlt' && <div className="w-full flex justify-end"><AbsenceChoice compact value={L.absenceOf(editing.entries[p.id])} onChange={(a) => setStatus(editing.id, p.id, 'fehlt', a)} /></div>}
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex justify-end">
            <button className={btnPrimary} onClick={() => { setEditId(null); notify(`Fehlzeiten vom ${L.fmtDate(editing.date)} gespeichert`, 'info'); }}><Check size={18} />Fertig</button>
          </div>
        </div>
      ) : lessons.length === 0 ? <p className="text-slate-500 text-sm">Noch keine Stunde gespeichert.</p> : (
        <>
          <p className="text-sm text-slate-500 mb-3">{lessons.length} Stunden, die neueste oben.{!readOnly && ' Mit „Ändern“ trägst du nachträglich ein, wer gefehlt hat, und ob entschuldigt, unentschuldigt (zählt 6) oder Schulveranstaltung.'}</p>
          <ul className="divide-y divide-slate-100 -mx-1">
            {lessons.map((l) => {
              const ids = Object.keys(l.entries || {});
              const late = ids.filter((id) => L.isLate(l.entries[id]));
              const abs = ids.filter((id) => L.isAbsent(l.entries[id]));
              const ev = ids.filter((id) => L.isSchoolEvent(l.entries[id]));
              return (
                <li key={l.id} className="px-1 py-2.5">
                  <div className="flex items-start gap-3">
                    <div className="w-[88px] shrink-0 tabular-nums"><div className="font-semibold text-slate-900">{L.fmtDate(l.date)}</div><div className="text-xs text-slate-400">{L.weekday(l.date)}</div></div>
                    <div className="flex-1 min-w-0">
                      <div className="text-slate-800">{l.topic || <span className="text-slate-400">Ohne Thema</span>}</div>
                      <div className="mt-1 text-sm flex gap-1.5"><Clock size={15} className="text-amber-600 shrink-0 mt-0.5" /><span className="text-slate-500 shrink-0">Zu spät:</span><span className={late.length ? 'text-slate-800' : 'text-slate-400'}>{late.length ? names(l, late) : 'niemand'}</span></div>
                      <div className="text-sm flex gap-1.5"><UserX size={15} className="text-slate-500 shrink-0 mt-0.5" /><span className="text-slate-500 shrink-0">Gefehlt:</span><span className={abs.length ? 'text-slate-800 font-medium' : 'text-slate-400'}>{abs.length ? names(l, abs) : 'niemand'}</span></div>
                      {ev.length > 0 && <div className="text-sm flex gap-1.5"><CalendarCheck size={15} className="text-sky-700 shrink-0 mt-0.5" /><span className="text-slate-500 shrink-0">Schulveranstaltung:</span><span className="text-slate-800">{names(l, ev)}</span></div>}
                    </div>
                    {!readOnly && <button className={`${btnGhost} !min-h-[40px] !px-2.5 text-xs shrink-0`} onClick={() => setEditId(l.id)} aria-label={`Fehlzeiten vom ${L.fmtDate(l.date)} anpassen`}><Pencil size={14} />Ändern</button>}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Modal>
  );
}

/* ---------- Fehlzeiten eines Kindes in seinen Kursen (für die Schülerakte) ---------- */
export function PupilAttendance({ courses, pid }) {
  const rows = courses.map((c) => ({ c, a: L.attendance(c, pid) })).filter(({ a }) => a.total > 0);
  if (!rows.length) return null;
  return (
    <div className="mb-4 rounded-xl bg-slate-50 px-3 py-2.5 text-sm">
      <div className="text-[11px] uppercase tracking-wider text-slate-500 mb-1">Fehlzeiten</div>
      {rows.map(({ c, a }) => (
        <div key={c.id} className="py-0.5">
          <span className="font-medium text-slate-800">{courseTitle(c)}:</span>{' '}
          {a.absent.length === 0 && a.late.length === 0 && a.event.length === 0 ? <span className="text-slate-500">nie gefehlt, nie zu spät ({a.total} Stunden)</span> : (
            <span className="text-slate-700">
              {a.absent.length > 0 ? <>gefehlt <b>{a.absent.length}×</b> von {a.total} Stunden{a.unexcused.length > 0 && <>, davon <b className="text-rose-700">{a.unexcused.length}× unentschuldigt</b></>} ({L.fmtDates(a.absent, pid)})</> : 'nie gefehlt'}
              {a.late.length > 0 && <> · zu spät <b>{a.late.length}×</b> ({L.fmtDates(a.late)})</>}
              {a.event.length > 0 && <> · Schulveranstaltung {a.event.length}× ({L.fmtDates(a.event)})</>}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
