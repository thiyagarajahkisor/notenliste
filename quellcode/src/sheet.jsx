// Entwicklungsgrafik und Schülerbogen (Druck/PDF für die Elternberatung)
import React from 'react';
import * as L from './logic.js';

export const SUBJECT_COLORS = ['#0369a1', '#e11d48', '#059669', '#d97706', '#7c3aed', '#0891b2', '#4d7c0f'];
const KA_COLOR = '#f59e0b';

// Notenentwicklung: je Fach eine Linie durch die Zeugnisnoten, gestrichelt weiter zum aktuellen Schnitt
export function DevChart({ entries, live, subjects, kas = [] }) {
  const zAll = entries.filter((e) => e.kind === 'zeugnis' && e.grade && e.value != null);
  const lAll = live.filter((l) => l.grade);
  // Klassenarbeiten: Schnitt je Fach und Halbjahr (inklusive laufender KAs)
  const kaGroups = {};
  [...entries.filter((e) => e.kind === 'ka' && e.grade && e.value != null), ...kas.filter((e) => e.grade && e.value != null)].forEach((e) => {
    const key = `${L.subjectKey(e.subject)}|${e.grade}|${Number(e.half) === 2 ? 2 : 1}`;
    (kaGroups[key] = kaGroups[key] || { subject: e.subject, grade: Number(e.grade), half: Number(e.half) === 2 ? 2 : 1, vals: [] }).vals.push(e.value);
  });
  const kAll = Object.values(kaGroups).map((g) => ({ ...g, value: g.vals.reduce((a, b) => a + b, 0) / g.vals.length, n: g.vals.length }));
  const pts = [...zAll, ...lAll, ...kAll];
  if (!pts.length) return null;
  const pk = (e) => Number(e.grade) * 2 + (Number(e.half) === 2 ? 1 : 0);
  const kMin = Math.min(...pts.map(pk)), kMax = Math.max(kMin + 1, ...pts.map(pk));
  const periods = [];
  for (let k = kMin; k <= kMax; k++) periods.push([Math.floor(k / 2), (k % 2) + 1]);
  const W = 640, H = 250, padL = 30, padR = 24, padT = 22, padB = 40;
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
          const ka = kAll.filter((e) => L.subjectKey(e.subject) === k).sort((a, b) => pk(a) - pk(b));
          return (
            <g key={k}>
              {ka.length > 1 && <polyline points={ka.map((e) => `${x(e)},${y(e.value)}`).join(' ')} fill="none" stroke={KA_COLOR} strokeWidth="2" strokeLinejoin="round" />}
              {ka.map((e, i) => (
                <g key={'k' + i}>
                  <rect x={x(e) - 5} y={y(e.value) - 5} width="10" height="10" rx="2" fill={KA_COLOR}><title>Klassenarbeiten {L.periodLabel(e)}: Schnitt {L.fmtNum(e.value)} aus {e.n} {e.n === 1 ? 'Arbeit' : 'Arbeiten'}</title></rect>
                  <text x={x(e)} y={y(e.value) + 20} textAnchor="middle" fontSize="11" fontWeight="600" fill="#b45309">{L.fmtNum(e.value, 1)}</text>
                </g>
              ))}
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
        {kAll.length > 0 && <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: KA_COLOR }} />Klassenarbeiten (Schnitt im Halbjahr)</span>}
        <span className="inline-flex items-center gap-1.5"><span className="w-4 border-t border-dashed border-slate-400" />Grenze 4</span>
      </div>
    </div>
  );
}


const TREND_TXT = { up: 'wird besser', flat: 'gleichbleibend', down: 'lässt nach' };
const CAT = [['pos', 'Stärken', '#047857'], ['orga', 'Arbeitsorganisation', '#b45309'], ['stoer', 'Verhalten im Unterricht', '#be123c']];
const LESSON_MARKS = [['++', 'sehr gut'], ['+', 'gut'], ['o', 'unauffällig'], ['-', 'schwach'], ['--', 'sehr schwach'], ['fehlt', 'gefehlt']];

// Alles, was der Bogen über ein Kind braucht: Akte, laufende Kurse, laufende Klassenarbeiten
export function pupilData(state, pid, tagsById) {
  const hist = state.history[pid] || [];
  const courses = state.courses.filter((c) => c.studentIds.includes(pid));
  const activeCourses = courses.filter((c) => !c.archived).sort(L.compareCourses);
  const live = activeCourses
    .map((c) => ({ course: c, subject: c.subject, grade: c.grade, half: L.courseHalf(c), value: L.computeStudent(pid, c, tagsById).total }))
    .filter((l) => l.value != null && l.grade && !hist.some((e) => e.kind === 'zeugnis' && e.courseId === l.course.id && e.half === l.half));
  const doneExam = new Set(hist.filter((e) => e.examId).map((e) => e.examId));
  const kas = activeCourses.flatMap((c) => (c.exams || []).filter((x) => x.type === 'KA' && x.grades && x.grades[pid] != null && !doneExam.has(x.id))
    .map((x) => ({ id: 'live_' + x.id, kind: 'ka', live: true, subject: c.subject, grade: c.grade, half: L.itemHalf(x), schoolYear: c.schoolYear, title: x.title, value: x.grades[pid], date: x.date })));
  const allSubjects = [...new Set([...state.courses.map((c) => L.subjectKey(c.subject)), ...hist.map((e) => L.subjectKey(e.subject))])];
  return { hist, live, kas, activeCourses, allSubjects };
}

const H2 = ({ children }) => <div style={{ fontSize: '11.5pt', fontWeight: 700, margin: '0 0 2mm', color: '#0c4a6e', borderBottom: '0.3mm solid #cbd5e1', paddingBottom: '1mm' }}>{children}</div>;
const Tile = ({ k, v, strong, warn }) => (
  <div style={{ border: '0.3mm solid #cbd5e1', borderRadius: '2mm', padding: '1.5mm 2.5mm', background: strong ? '#f0f9ff' : '#fff' }}>
    <div style={{ fontSize: '7.5pt', textTransform: 'uppercase', letterSpacing: '.04em', color: '#64748b' }}>{k}</div>
    <div style={{ fontSize: strong ? '17pt' : '12pt', fontWeight: 700, color: warn ? '#c2410c' : '#0f172a' }}>{v}</div>
  </div>
);

// Schülerbogen auf A4 für die Elternberatung (über „Drucken“ auch als PDF speicherbar)
export function PupilSheet({ state, pupil, tagsById, last = true }) {
  const { hist, live, kas, activeCourses, allSubjects } = pupilData(state, pupil.id, tagsById);
  const subjects = [...new Set([...activeCourses.map((c) => c.subject), ...hist.map((e) => e.subject)].filter(Boolean))]
    .sort((a, b) => (L.subjectKey(a) === 'mathematik' ? -1 : L.subjectKey(b) === 'mathematik' ? 1 : a.localeCompare(b, 'de')));
  const pk = (e) => Number(e.grade) * 2 + (Number(e.half) === 2 ? 1 : 0);
  return (
    <div className="print-sheet" style={{ fontSize: '9.5pt', breakAfter: last ? 'auto' : 'page' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '4mm', borderBottom: '0.5mm solid #0c4a6e', paddingBottom: '2.5mm', marginBottom: '4mm' }}>
        <img src="icons/logo.png" alt="" style={{ width: 46, height: 46 }} />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: '8pt', color: '#64748b', textTransform: 'uppercase', letterSpacing: '.06em' }}>Schülerbogen · Elternberatung</div>
          <div style={{ fontSize: '17pt', fontWeight: 700, lineHeight: 1.15 }}>{pupil.name}</div>
          <div style={{ fontSize: '9pt', color: '#475569' }}>{activeCourses.map((c) => `${c.name} ${c.subject}${c.grade ? ` · Klasse ${c.grade}` : ''} · ${c.schoolYear}`).join('  |  ') || 'kein laufender Kurs'}</div>
        </div>
        <div style={{ fontSize: '8.5pt', color: '#64748b', textAlign: 'right' }}>Stand<br /><b style={{ color: '#0f172a' }}>{L.fmtDate(L.todayISO())}</b></div>
      </div>

      {activeCourses.map((c) => {
        const half = L.courseHalf(c);
        const r = L.computeStudent(pupil.id, c, tagsById, half);
        const withKA = L.hasKA(c);
        const lessons = L.inHalf(c.lessons, half).filter((l) => l.entries[pupil.id]).sort((a, b) => (a.date < b.date ? -1 : 1));
        const marks = Object.fromEntries(LESSON_MARKS.map(([m]) => [m, 0]));
        lessons.forEach((l) => { const e = l.entries[pupil.id]; if (e.grade === 'fehlt' ? L.isAbsent(e) : e.grade in marks) marks[e.grade]++; });
        const notes = lessons.filter((l) => l.entries[pupil.id].note).slice(-6).reverse();
        const byCat = CAT.map(([cat, title, col]) => [title, col, r.tagList.filter((t) => t.tag.cat === cat)]).filter(([, , l]) => l.length);
        const exams = L.inHalf(c.exams, half).filter((x) => x.grades && x.grades[pupil.id] != null).sort((a, b) => (a.date < b.date ? -1 : 1));
        const att = L.attendance(c, pupil.id);
        return (
          <div key={c.id} style={{ marginBottom: '4mm' }}>
            <div className="no-break" style={{ marginBottom: '4mm' }}>
              <H2>Aktueller Stand {c.subject} · {half}. Halbjahr {c.schoolYear}</H2>
              <div style={{ display: 'grid', gridTemplateColumns: withKA ? '1.3fr 1fr 1fr 1fr 1fr' : '1.3fr 1fr 1fr 1fr', gap: '2mm' }}>
                <Tile strong k="Zeugnis-Vorschlag" v={r.report == null ? '–' : L.fmtGrade(r.report)} warn={r.risk} />
                <Tile k="Gesamtschnitt" v={L.fmtNum(r.total)} />
                {withKA && <Tile k="Klassenarbeiten" v={L.fmtNum(r.kaAvg)} />}
                <Tile k="Sonstige Mitarbeit" v={L.fmtNum(r.somi)} />
                <Tile k="Tendenz Mitarbeit" v={r.trend ? TREND_TXT[r.trend] : '–'} />
              </div>
              {r.risk && <div style={{ marginTop: '1.5mm', fontSize: '9pt' }}><b style={{ color: '#c2410c' }}>Versetzung in diesem Fach gefährdet (Schnitt 4- oder schlechter).</b></div>}
              {att.total > 0 && (
                <div style={{ marginTop: '1.5mm', fontSize: '9pt' }}>
                  <b>Fehlzeiten im Schuljahr ({att.total} Stunden): </b>
                  {att.absent.length ? `gefehlt ${att.absent.length}×${att.unexcused.length ? `, davon ${att.unexcused.length}× unentschuldigt` : ''} (${L.fmtDates(att.absent, pupil.id)})` : 'nie gefehlt'}
                  {att.late.length ? ` · zu spät ${att.late.length}× (${L.fmtDates(att.late)})` : ' · nie zu spät'}
                </div>
              )}
              {exams.length > 0 && <div style={{ marginTop: '1.5mm', fontSize: '9pt' }}><b>Noten in diesem Halbjahr: </b>{exams.map((x) => `${x.title || x.type} ${L.fmtGrade(x.grades[pupil.id])}`).join(' · ')}</div>}
            </div>

            <div className="no-break" style={{ marginBottom: '4mm' }}>
              <H2>Mitarbeit im Unterricht ({lessons.length} bewertete Stunden)</H2>
              <div style={{ display: 'flex', gap: '1.5mm', marginBottom: '2.5mm' }}>
                {LESSON_MARKS.map(([m, t]) => (
                  <div key={m} style={{ flex: 1, textAlign: 'center', border: '0.3mm solid #e2e8f0', borderRadius: '1.5mm', padding: '1mm 0' }}>
                    <div style={{ fontWeight: 700, fontSize: '11pt', fontFamily: 'ui-monospace, Menlo, monospace' }}>{marks[m]}×</div>
                    <div style={{ fontSize: '7.5pt', color: '#64748b' }}>{m === 'fehlt' ? t : `${m} ${t}`}</div>
                  </div>
                ))}
              </div>
              {byCat.length === 0 ? <div style={{ color: '#64748b' }}>Keine Beobachtungen in diesem Halbjahr.</div> : (
                <div style={{ display: 'grid', gridTemplateColumns: `repeat(${byCat.length}, 1fr)`, gap: '3mm' }}>
                  {byCat.map(([title, col, list]) => (
                    <div key={title}>
                      <div style={{ fontWeight: 700, color: col, marginBottom: '0.8mm' }}>{title}</div>
                      {list.map((t) => <div key={t.tag.id} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '0.2mm dotted #cbd5e1', padding: '0.4mm 0' }}><span>{t.tag.label}</span><b>{t.n}×</b></div>)}
                    </div>
                  ))}
                </div>
              )}
              {notes.length > 0 && (
                <div style={{ marginTop: '2.5mm' }}>
                  <div style={{ fontWeight: 700, marginBottom: '0.8mm' }}>Notizen aus dem Unterricht</div>
                  {notes.map((l) => <div key={l.id} style={{ padding: '0.3mm 0' }}><span style={{ color: '#64748b' }}>{L.fmtDate(l.date)}:</span> {l.entries[pupil.id].note}</div>)}
                </div>
              )}
            </div>
          </div>
        );
      })}

      {hist.length + live.length + kas.length > 0 && (
        <div className="no-break" style={{ marginBottom: '4mm' }}>
          <H2>Entwicklung über die Schuljahre</H2>
          <DevChart entries={hist} live={live} kas={kas} subjects={allSubjects} />
        </div>
      )}

      {subjects.map((subject) => {
        const k = L.subjectKey(subject);
        const rows = {};
        const add = (e) => { const key = pk(e); (rows[key] = rows[key] || { grade: e.grade, half: Number(e.half) === 2 ? 2 : 1, schoolYear: e.schoolYear, ka: [], z: null, q: null, cur: null }); return rows[key]; };
        [...hist, ...kas].filter((e) => L.subjectKey(e.subject) === k && e.grade).forEach((e) => {
          const r = add(e);
          if (e.schoolYear && !r.schoolYear) r.schoolYear = e.schoolYear;
          if (e.kind === 'ka') r.ka.push(e); else if (e.kind === 'zeugnis') r.z = e.value; else if (e.kind === 'quartal') r.q = e.value;
        });
        live.filter((l) => L.subjectKey(l.subject) === k).forEach((l) => { const r = add({ ...l, schoolYear: l.course.schoolYear }); r.cur = l.value; });
        const list = Object.keys(rows).map(Number).sort((a, b) => a - b).map((key) => rows[key]);
        if (!list.length) return null;
        const th = { padding: '1.2mm 2mm', textAlign: 'left', fontSize: '8pt', textTransform: 'uppercase', letterSpacing: '.04em', color: '#475569', background: '#f1f5f9' };
        const td = { padding: '1.2mm 2mm', borderTop: '0.2mm solid #e2e8f0', verticalAlign: 'top' };
        return (
          <div key={subject} className="no-break" style={{ marginBottom: '4mm' }}>
            <H2>Alle Noten in {subject}</H2>
            <table style={{ width: '100%', borderCollapse: 'collapse', border: '0.3mm solid #cbd5e1' }}>
              <thead><tr><th style={th}>Halbjahr</th><th style={th}>Schuljahr</th><th style={th}>Klassenarbeiten</th><th style={{ ...th, textAlign: 'right' }}>KA-Schnitt</th><th style={{ ...th, textAlign: 'right' }}>Zeugnis</th></tr></thead>
              <tbody>
                {list.map((r) => {
                  const kaAvg = r.ka.length ? r.ka.reduce((a, e) => a + e.value, 0) / r.ka.length : null;
                  return (
                    <tr key={`${r.grade}.${r.half}`}>
                      <td style={{ ...td, fontWeight: 700 }}>{r.grade}.{r.half}</td>
                      <td style={{ ...td, color: '#64748b' }}>{r.schoolYear || ''}</td>
                      <td style={td}>{r.ka.length ? r.ka.sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).map((e) => <span key={e.id} style={{ marginRight: '3mm', whiteSpace: 'nowrap' }}>{e.title || 'KA'}: <b>{L.fmtGrade(e.value)}</b></span>) : <span style={{ color: '#94a3b8' }}>–</span>}{r.q != null && <div style={{ color: '#475569' }}>Quartalsnote: <b>{L.fmtGrade(r.q)}</b></div>}</td>
                      <td style={{ ...td, textAlign: 'right' }}>{kaAvg == null ? '–' : L.fmtNum(kaAvg)}</td>
                      <td style={{ ...td, textAlign: 'right', fontWeight: 700, fontSize: '10.5pt' }}>{r.z != null ? L.fmtGrade(r.z) : r.cur != null ? <span style={{ fontWeight: 400, fontSize: '9pt', color: '#475569' }}>läuft (Vorschlag {L.fmtGrade(L.tendencyReport(r.cur))})</span> : '–'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      })}

      <div className="no-break">
        <H2>Gespräch und Vereinbarungen</H2>
        {[0, 1, 2, 3, 4].map((i) => <div key={i} style={{ borderBottom: '0.3mm solid #cbd5e1', height: '8mm' }} />)}
        <div style={{ display: 'flex', gap: '10mm', marginTop: '9mm', fontSize: '8pt', color: '#64748b' }}>
          <div style={{ flex: 1, borderTop: '0.3mm solid #94a3b8', paddingTop: '1mm' }}>Datum, Lehrkraft</div>
          <div style={{ flex: 1, borderTop: '0.3mm solid #94a3b8', paddingTop: '1mm' }}>Erziehungsberechtigte</div>
        </div>
      </div>
    </div>
  );
}
