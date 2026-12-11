import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Check, TrendingUp, TrendingDown, ArrowRight } from 'lucide-react';

export const LESSON_STYLE = {
  '++': 'bg-emerald-600 text-white border-emerald-600',
  '+': 'bg-emerald-100 text-emerald-800 border-emerald-300',
  o: 'bg-white text-slate-500 border-slate-200',
  '-': 'bg-amber-100 text-amber-800 border-amber-300',
  '--': 'bg-rose-600 text-white border-rose-600',
  fehlt: 'bg-slate-100 text-slate-400 border-dashed border-slate-300',
};
export const LESSON_BTN_ACTIVE = {
  '++': 'bg-emerald-600 text-white border-emerald-600 ring-4 ring-emerald-200',
  '+': 'bg-emerald-500 text-white border-emerald-500 ring-4 ring-emerald-100',
  o: 'bg-slate-700 text-white border-slate-700 ring-4 ring-slate-200',
  '-': 'bg-amber-500 text-white border-amber-500 ring-4 ring-amber-100',
  '--': 'bg-rose-600 text-white border-rose-600 ring-4 ring-rose-200',
  fehlt: 'bg-slate-500 text-white border-slate-500 ring-4 ring-slate-200',
};
export const CHIP = {
  pos: { off: 'bg-white text-emerald-700 border-emerald-300 hover:bg-emerald-50', on: 'bg-emerald-600 text-white border-emerald-600', dot: 'bg-emerald-500', soft: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  orga: { off: 'bg-white text-amber-700 border-amber-300 hover:bg-amber-50', on: 'bg-amber-400 text-amber-950 border-amber-400', dot: 'bg-amber-400', soft: 'bg-amber-50 text-amber-800 border-amber-200' },
  stoer: { off: 'bg-white text-rose-700 border-rose-300 hover:bg-rose-50', on: 'bg-rose-600 text-white border-rose-600', dot: 'bg-rose-500', soft: 'bg-rose-50 text-rose-800 border-rose-200' },
};
// Ruhige Farben: Noten neutral, nur Gefährdet (ab 4-) orange und 5/6 rot
export const gradeTone = (v) => {
  if (v == null) return 'text-slate-400';
  if (v < 4.17) return 'text-slate-800';
  if (v < 5) return 'text-orange-700';
  return 'text-rose-700';
};
export const btn = 'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl font-medium transition active:scale-[.98] focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-200 disabled:opacity-40 disabled:pointer-events-none';
export const btnPrimary = `${btn} bg-sky-800 text-white hover:bg-sky-900`;
export const btnGhost = `${btn} bg-white text-slate-700 border border-slate-200 hover:bg-slate-50`;
export const btnDanger = `${btn} bg-white text-rose-700 border border-rose-200 hover:bg-rose-50`;
export const input = 'min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-sky-100 focus:border-sky-400 disabled:bg-slate-50 disabled:text-slate-500';
export const card = 'bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,.04)]';
export const label = 'block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5';

export function Logo({ size = 36 }) {
  return <img src="icons/logo.png" width={size} height={size} alt="" aria-hidden="true" className="shrink-0 rounded-full bg-white" style={{ width: size, height: size }} />;
}

export function Modal({ open, onClose, title, children, footer, wide }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px] fade-in" onClick={onClose} />
      <div className={`relative w-full ${wide ? 'sm:max-w-3xl' : 'sm:max-w-xl'} max-h-[92vh] flex flex-col bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl sheet-in`}>
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-100">
          <div className="min-w-0 font-display text-lg font-semibold text-slate-900 truncate">{title}</div>
          <button className="h-11 w-11 shrink-0 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100" onClick={onClose} aria-label="Schließen"><X size={22} /></button>
        </div>
        <div className="overflow-y-auto px-5 py-4 flex-1">{children}</div>
        {footer && <div className="px-5 py-3 border-t border-slate-100 pb-[max(12px,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

// Knopf ohne Rückfrage: Fehler lassen sich über „Rückgängig“ in der Meldung zurücknehmen
export function ActionButton({ children, onConfirm, className = btnDanger, icon, disabled }) {
  return <button className={className} disabled={disabled} onClick={(e) => { e.stopPropagation(); onConfirm(); }}>{icon}{children}</button>;
}

export function ConfirmButton({ children, confirmText = 'Wirklich?', onConfirm, className = btnDanger, icon, disabled }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  if (armed) {
    return (
      <span className="inline-flex gap-2">
        <button className={`${btn} bg-rose-600 text-white hover:bg-rose-700`} onClick={(e) => { e.stopPropagation(); setArmed(false); onConfirm(); }}>
          <Check size={18} />{confirmText}
        </button>
        <button className={btnGhost} onClick={(e) => { e.stopPropagation(); setArmed(false); }} aria-label="Abbrechen"><X size={18} /></button>
      </span>
    );
  }
  return <button className={className} disabled={disabled} onClick={(e) => { e.stopPropagation(); setArmed(true); }}>{icon}{children}</button>;
}

export function TrendIcon({ trend, size = 18 }) {
  if (trend === 'up') return <span className="inline-flex items-center text-emerald-700" title="steigend (Leistung verbessert sich)"><TrendingUp size={size} /><span className="sr-only">steigend</span></span>;
  if (trend === 'down') return <span className="inline-flex items-center text-rose-600" title="fallend (Leistung lässt nach)"><TrendingDown size={size} /><span className="sr-only">fallend</span></span>;
  if (trend === 'flat') return <span className="inline-flex items-center text-slate-400" title="konstant"><ArrowRight size={size} /><span className="sr-only">konstant</span></span>;
  return <span className="text-slate-300">–</span>;
}

export function TagPill({ tag, n }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${CHIP[tag.cat].soft}`}>
      {n != null && <span className="tabular-nums font-semibold">{n}×</span>}{tag.label}
    </span>
  );
}

export function EmptyState({ icon, title, text, action }) {
  return (
    <div className={`${card} p-8 text-center`}>
      <div className="mx-auto mb-3 h-12 w-12 rounded-2xl bg-sky-50 text-sky-700 flex items-center justify-center">{icon}</div>
      <div className="font-display text-lg font-semibold text-slate-800">{title}</div>
      <p className="mt-1 text-slate-500 max-w-md mx-auto">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Segmented({ value, onChange, options, small }) {
  return (
    <div className="inline-flex gap-1 bg-slate-100 rounded-xl p-1">
      {options.map(([k, l]) => (
        <button type="button" key={k} onClick={() => onChange(k)}
          className={`${btn} ${small ? '!min-h-[36px] !px-3' : '!min-h-[40px]'} text-sm ${value === k ? 'bg-white shadow-sm text-sky-900' : 'text-slate-600'}`}>{l}</button>
      ))}
    </div>
  );
}

// Kleines „?“: Tippen zeigt eine kurze Erklärung (schwebt über allem, auch in Tabellen)
export function Help({ children, label = 'Erklärung' }) {
  const [pos, setPos] = useState(null);
  const ref = React.useRef(null);
  useEffect(() => {
    if (!pos) return;
    const close = (e) => { if (ref.current && ref.current.contains(e.target)) return; setPos(null); };
    const off = () => setPos(null);
    document.addEventListener('pointerdown', close);
    window.addEventListener('scroll', off, true);
    window.addEventListener('resize', off);
    return () => { document.removeEventListener('pointerdown', close); window.removeEventListener('scroll', off, true); window.removeEventListener('resize', off); };
  }, [pos]);
  const toggle = (e) => {
    e.stopPropagation(); e.preventDefault();
    if (pos) { setPos(null); return; }
    const r = e.currentTarget.getBoundingClientRect();
    const w = Math.min(280, window.innerWidth - 24);
    const left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2));
    const below = r.bottom + 8 + 140 < window.innerHeight;
    setPos({ left, w, top: below ? r.bottom + 8 : null, bottom: below ? null : window.innerHeight - r.top + 8 });
  };
  return (
    <>
      <button type="button" ref={ref} onClick={toggle} aria-label={label} aria-expanded={!!pos}
        className="relative inline-flex h-4 w-4 items-center justify-center rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold normal-case tracking-normal align-middle ml-1 hover:bg-sky-100 hover:text-sky-800 after:absolute after:-inset-3 after:content-['']">?</button>
      {pos && createPortal(
        <div role="tooltip" className="fixed z-[70] rounded-2xl bg-slate-900 text-white text-sm leading-snug px-4 py-3 shadow-2xl normal-case tracking-normal font-normal text-left"
          style={{ left: pos.left, width: pos.w, top: pos.top ?? undefined, bottom: pos.bottom ?? undefined }}>{children}</div>,
        document.body)}
    </>
  );
}

// Förderschwerpunkte (NRW, AO-SF) für die Infos zum Kind
export const FOERDER_AREAS = ['Lernen', 'Sprache', 'Emotionale und soziale Entwicklung', 'Geistige Entwicklung', 'Hören und Kommunikation', 'Sehen', 'Körperliche und motorische Entwicklung', 'Sonstiges'];

// Dezente Kennzeichen am Namen: NTA (Nachteilsausgleich) und Förderbedarf
export function PupilBadges({ pupil, className = '' }) {
  const info = pupil && pupil.info;
  if (!info || (!info.nta && !info.foerder)) return null;
  const base = 'inline-flex items-center rounded-md px-1.5 py-px text-[10px] font-semibold leading-4 tracking-wide border align-middle';
  return (
    <span className={`inline-flex gap-1 ${className}`}>
      {info.nta && <span className={`${base} bg-amber-50 text-amber-800 border-amber-200`} title={`Nachteilsausgleich${info.ntaText ? ': ' + info.ntaText : ''}`}>NTA</span>}
      {info.foerder && <span className={`${base} bg-violet-50 text-violet-800 border-violet-200`} title={`Förderbedarf: ${info.foerder}${info.foerderText ? ' (' + info.foerderText + ')' : ''}`}>Förder</span>}
    </span>
  );
}

/* Handy-Tastaturen mit Ziffernblock haben kein „+“ (Android) bzw. weder „+“ noch „-“ (iPhone).
   Solange ein Notenfeld (data-grade) den Fokus hat, erscheint deshalb über der Tastatur eine Leiste mit + und −. */
export function GradeKeys() {
  const [el, setEl] = useState(null);
  const [bottom, setBottom] = useState(0);
  useEffect(() => {
    const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (!touch) return undefined;
    const onIn = (e) => {
      const t = e.target instanceof HTMLInputElement && e.target.dataset.grade != null && !e.target.disabled ? e.target : null;
      setEl(t);
      if (t) setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 350); // nicht hinter Leiste/Tastatur verstecken
    };
    const onOut = () => setTimeout(() => { const a = document.activeElement; if (!(a instanceof HTMLInputElement && a.dataset.grade != null)) setEl(null); }, 0);
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    return () => { document.removeEventListener('focusin', onIn); document.removeEventListener('focusout', onOut); };
  }, []);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!el || !vv) { setBottom(0); return undefined; }
    const place = () => setBottom(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
    place();
    vv.addEventListener('resize', place);
    vv.addEventListener('scroll', place);
    return () => { vv.removeEventListener('resize', place); vv.removeEventListener('scroll', place); };
  }, [el]);
  if (!el) return null;
  const put = (sign) => {
    const cur = el.value.trim().replace(/[+\-–]$/, '');
    const next = /^[1-6]$/.test(cur) ? cur + sign : cur;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, next);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const key = 'min-h-[48px] flex-1 rounded-xl bg-white border border-slate-200 text-2xl font-semibold text-slate-800 active:bg-sky-100';
  const keep = (e) => e.preventDefault(); // Fokus im Notenfeld lassen, Tastatur bleibt offen
  return (
    <div className="fixed inset-x-0 z-[60] border-t border-slate-200 bg-slate-100/95 px-3 py-2 flex gap-2" style={{ bottom }} onPointerDown={keep} onMouseDown={keep}>
      <button type="button" className={key} aria-label="Plus" onClick={() => put('+')}>+</button>
      <button type="button" className={key} aria-label="Minus" onClick={() => put('-')}>−</button>
    </div>
  );
}
