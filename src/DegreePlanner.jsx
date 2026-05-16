import React, { useState, useEffect, useMemo, useRef } from 'react';

// ============================================================
// CONSTANTS
// ============================================================
const STORAGE_KEY = 'btech_planner_v1';

const GRADE_POINTS = { AA: 10, AP: 10, AB: 9, BB: 8, BC: 7, CC: 6, CD: 5, DD: 4 };
const GRADES = ['AA', 'AP', 'AB', 'BB', 'BC', 'CC', 'CD', 'DD', 'Ungraded'];

const TAGS = [
  'Core course',
  'Department elective',
  'Institute elective',
  'HASMED elective',
  'Flexible elective',
  'Minor 1',
  'Minor 2',
  'Honors',
  'ALC',
];

// Major CPI = everything except Minor 1, Minor 2, Honors, and ALC
const MAJOR_TAGS = new Set([
  'Core course',
  'Department elective',
  'Institute elective',
  'HASMED elective',
  'Flexible elective',
]);

// Playground shows everything except Core (Core hidden entirely)
const PLAYGROUND_TAGS = [
  'Department elective',
  'Institute elective',
  'HASMED elective',
  'Flexible elective',
  'Minor 1',
  'Minor 2',
  'Honors',
  'ALC',
];

// Tags that have a min/max requirement (ALC has no requirement)
const PROFILE_TAGS = [
  'Department elective',
  'Institute elective',
  'HASMED elective',
  'Flexible elective',
  'Minor 1',
  'Minor 2',
  'Honors',
];

const TAG_TO_PROFILE_KEY = {
  'Department elective': 'deptElective',
  'Institute elective': 'instElective',
  'HASMED elective': 'hasmed',
  'Flexible elective': 'flexible',
  'Minor 1': 'minor1',
  'Minor 2': 'minor2',
  'Honors': 'honors',
};

const PROFILE_KEY_LABELS = {
  deptElective: 'Department Electives',
  instElective: 'Institute Electives',
  hasmed: 'HASMED Electives',
  flexible: 'Flexible Electives',
  minor1: 'Minor 1',
  minor2: 'Minor 2',
  honors: 'Honors',
};

const DEFAULT_PROFILE = {
  deptElective: { min: 18, max: 30 },
  instElective: { min: 9, max: 15 },
  hasmed: { min: 12, max: 18 },
  flexible: { min: 6, max: 12 },
  minor1: { min: 24, max: 30 },
  minor2: { min: 24, max: 30 },
  honors: { min: 18, max: 24 },
};

// ============================================================
// HELPERS
// ============================================================
const newId = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36);

const gradePoints = (g) => (g in GRADE_POINTS ? GRADE_POINTS[g] : null);
const formatCPI = (v) => (v === null ? '—' : v.toFixed(2));
const sumCredits = (arr) => arr.reduce((s, c) => s + Number(c.credits || 0), 0);

function computeCPI(courses, predicate) {
  let weighted = 0;
  let totalCredits = 0;
  for (const c of courses) {
    if (c.tag === 'ALC') continue;
    if (!predicate(c)) continue;
    const pts = gradePoints(c.grade);
    if (pts === null) continue;
    const cr = Number(c.credits || 0);
    weighted += pts * cr;
    totalCredits += cr;
  }
  if (totalCredits === 0) return { value: null, credits: 0, count: 0 };
  const count = courses.filter(
    (c) => c.tag !== 'ALC' && predicate(c) && gradePoints(c.grade) !== null,
  ).length;
  return { value: weighted / totalCredits, credits: totalCredits, count };
}

const isMajor = (c) => MAJOR_TAGS.has(c.tag);
const isMinor1 = (c) => c.tag === 'Minor 1';
const isMinor2 = (c) => c.tag === 'Minor 2';
const isHonors = (c) => c.tag === 'Honors';

// ============================================================
// PERSISTENCE
// ============================================================
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (p && p.version === 1 && p.profile && Array.isArray(p.courses)) return p;
  } catch (e) { /* ignore */ }
  return null;
}
function saveState(profile, courses) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, profile, courses }));
  } catch (e) { /* ignore */ }
}

// ============================================================
// SHARED UI BITS
// ============================================================
const inputCls =
  'w-full rounded-md border border-border-warm bg-white px-3 py-2 text-sm text-ink placeholder:text-mute/60 focus:outline-none focus:ring-2 focus:ring-oxford/30 focus:border-oxford transition';
const labelCls =
  'block text-[11px] font-medium uppercase tracking-wider text-mute mb-1.5';
const btnBase =
  'inline-flex items-center justify-center gap-1.5 rounded-md px-3.5 py-2 text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed';
const btnPrimary = `${btnBase} bg-ink text-parchment hover:bg-oxford`;
const btnSecondary = `${btnBase} border border-border-warm bg-white text-ink hover:bg-cream`;
const btnDanger = `${btnBase} bg-red-800 text-white hover:bg-red-900`;
const btnGhost = `${btnBase} text-ink hover:bg-cream`;

function IconBtn({ children, onClick, title }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className="inline-flex items-center justify-center h-8 w-8 rounded-md text-mute hover:text-ink hover:bg-cream transition"
    >
      {children}
    </button>
  );
}

function Modal({ open, title, message, confirmLabel, danger, onConfirm, onCancel }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink/40" onClick={onCancel}></div>
      <div className="relative bg-white rounded-lg border border-border-warm shadow-2xl max-w-md w-full p-6">
        <h3 className="font-serif text-2xl text-ink mb-2">{title}</h3>
        <p className="text-sm text-mute mb-6 leading-relaxed">{message}</p>
        <div className="flex justify-end gap-2">
          <button onClick={onCancel} className={btnSecondary}>Cancel</button>
          <button onClick={onConfirm} className={danger ? btnDanger : btnPrimary}>
            {confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Toast({ toast }) {
  if (!toast) return null;
  const tone =
    toast.type === 'success' ? 'bg-emerald-700' :
    toast.type === 'error'   ? 'bg-red-800' :
                               'bg-ink';
  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50">
      <div className={`${tone} text-parchment text-sm px-4 py-2.5 rounded-md shadow-lg max-w-md`}>
        {toast.message}
      </div>
    </div>
  );
}

// ============================================================
// HEADER (planner-local mode switcher + icon actions)
// ============================================================
function Header({ mode, onSetMode, onSettings, onExport, onImport, onClear, hasData }) {
  const fileRef = useRef(null);

  return (
    <header className="border-b border-border-warm bg-parchment/95 backdrop-blur-sm">
      <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-ink flex items-center justify-center">
            <span className="font-serif text-parchment text-lg leading-none">T</span>
          </div>
          <div>
            <h1 className="font-serif text-xl text-ink leading-tight">BTech Degree Planner</h1>
            <p className="text-[11px] text-mute uppercase tracking-wider">Transcript · Strategy · Forecast</p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {mode !== 'setup' && (
            <div className="flex items-center mr-2 border border-border-warm rounded-md bg-white p-0.5">
              <button
                onClick={() => onSetMode('main')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition ${mode === 'main' ? 'bg-ink text-parchment' : 'text-mute hover:text-ink'}`}
              >
                Transcript
              </button>
              <button
                onClick={() => onSetMode('playground')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition ${mode === 'playground' ? 'bg-ink text-parchment' : 'text-mute hover:text-ink'}`}
              >
                Playground
              </button>
            </div>
          )}

          {hasData && (
            <IconBtn title="Settings" onClick={onSettings}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
            </IconBtn>
          )}
          <IconBtn title="Export JSON" onClick={onExport}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          </IconBtn>
          <IconBtn title="Import JSON" onClick={() => fileRef.current && fileRef.current.click()}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
          </IconBtn>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files && e.target.files[0];
              if (f) onImport(f);
              e.target.value = '';
            }}
          />
          {hasData && (
            <IconBtn title="Clear all data" onClick={onClear}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/></svg>
            </IconBtn>
          )}
        </div>
      </div>
    </header>
  );
}

// ============================================================
// PROFILE SETUP
// ============================================================
function ProfileSetup({ initial, isFirstTime, onSave, onCancel }) {
  const [draft, setDraft] = useState(() => JSON.parse(JSON.stringify(initial || DEFAULT_PROFILE)));
  const [errors, setErrors] = useState({});

  const set = (key, field, val) => {
    const n = val === '' ? '' : Number(val);
    setDraft((d) => ({ ...d, [key]: { ...d[key], [field]: n } }));
  };

  const validate = () => {
    const e = {};
    for (const key of Object.keys(draft)) {
      const { min, max } = draft[key];
      if (min === '' || min === undefined || Number.isNaN(Number(min)) || Number(min) < 0) e[key + '_min'] = 'Required, ≥ 0';
      if (max === '' || max === undefined || Number.isNaN(Number(max)) || Number(max) < 0) e[key + '_max'] = 'Required, ≥ 0';
      if (!e[key + '_min'] && !e[key + '_max'] && Number(max) < Number(min)) e[key + '_max'] = 'Max must be ≥ min';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = () => {
    if (!validate()) return;
    const clean = {};
    for (const k of Object.keys(draft)) {
      clean[k] = { min: Number(draft[k].min), max: Number(draft[k].max) };
    }
    onSave(clean);
  };

  return (
    <div className="max-w-3xl mx-auto px-6 py-12">
      <div className="mb-10">
        <p className="text-[11px] uppercase tracking-[0.2em] text-mute mb-3">
          {isFirstTime ? 'Step 1 of 1 · Onboarding' : 'Edit Requirements'}
        </p>
        <h2 className="font-serif text-4xl text-ink mb-3">
          {isFirstTime ? 'Define your degree' : 'Update your degree rules'}
        </h2>
        <p className="text-mute leading-relaxed max-w-xl">
          Set the credit requirements that the planner will enforce throughout. Use the <span className="font-medium text-ink">min</span> field for the minimum credits needed to satisfy the bucket and <span className="font-medium text-ink">max</span> for the ceiling — Playground mode will refuse drops that exceed it.
        </p>
      </div>

      <div className="bg-white rounded-lg border border-border-warm overflow-hidden">
        <div className="grid grid-cols-[1fr_120px_120px] gap-4 px-6 py-3 border-b border-border-warm bg-cream/40 text-[11px] uppercase tracking-wider text-mute font-medium">
          <div>Category</div>
          <div>Min credits</div>
          <div>Max credits</div>
        </div>

        {PROFILE_TAGS.map((tag) => {
          const key = TAG_TO_PROFILE_KEY[tag];
          return (
            <div key={key} className="grid grid-cols-[1fr_120px_120px] gap-4 px-6 py-4 border-b border-border-warm last:border-b-0 items-center">
              <div>
                <div className="text-ink font-medium">{PROFILE_KEY_LABELS[key]}</div>
                <div className="text-xs text-mute mt-0.5">
                  {key === 'minor1' || key === 'minor2' ? 'Counts toward its own CPI only' :
                   key === 'honors' ? 'Counts toward Honors CPI only' :
                   'Counts toward Major CPI'}
                </div>
              </div>
              <div>
                <input
                  type="number"
                  min="0"
                  value={draft[key].min}
                  onChange={(e) => set(key, 'min', e.target.value)}
                  className={`${inputCls} tabular ${errors[key + '_min'] ? 'border-red-700 focus:ring-red-300 focus:border-red-700' : ''}`}
                />
                {errors[key + '_min'] && <p className="text-[10px] text-red-700 mt-1">{errors[key + '_min']}</p>}
              </div>
              <div>
                <input
                  type="number"
                  min="0"
                  value={draft[key].max}
                  onChange={(e) => set(key, 'max', e.target.value)}
                  className={`${inputCls} tabular ${errors[key + '_max'] ? 'border-red-700 focus:ring-red-300 focus:border-red-700' : ''}`}
                />
                {errors[key + '_max'] && <p className="text-[10px] text-red-700 mt-1">{errors[key + '_max']}</p>}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-8 flex justify-end gap-3">
        {!isFirstTime && <button onClick={onCancel} className={btnSecondary}>Cancel</button>}
        <button onClick={submit} className={btnPrimary}>
          {isFirstTime ? 'Begin planning' : 'Save changes'}
        </button>
      </div>

      <p className="text-xs text-mute mt-6 leading-relaxed">
        <span className="font-medium text-ink">Note:</span> Core courses and ALC are not configured here. Core is part of Major CPI automatically; ALC is excluded from all CPIs and has no credit cap.
      </p>
    </div>
  );
}

// ============================================================
// CPI DASHBOARD
// ============================================================
function CPIDashboard({ courses, label }) {
  const major  = useMemo(() => computeCPI(courses, isMajor),  [courses]);
  const minor1 = useMemo(() => computeCPI(courses, isMinor1), [courses]);
  const minor2 = useMemo(() => computeCPI(courses, isMinor2), [courses]);
  const honors = useMemo(() => computeCPI(courses, isHonors), [courses]);

  const Card = ({ label, data, accent }) => (
    <div className="bg-white border border-border-warm rounded-lg p-5">
      <div className="flex items-center justify-between mb-3">
        <p className="text-[10px] uppercase tracking-[0.18em] text-mute font-medium">{label}</p>
        <span className={`w-1.5 h-1.5 rounded-full ${accent}`}></span>
      </div>
      <p className="font-serif text-4xl text-ink tabular leading-none mb-3">{formatCPI(data.value)}</p>
      <p className="text-[11px] text-mute tabular">
        {data.credits > 0 ? `${data.credits} cr · ${data.count} ${data.count === 1 ? 'course' : 'courses'}` : 'No graded courses yet'}
      </p>
    </div>
  );

  return (
    <div>
      {label && <p className="text-[11px] uppercase tracking-[0.2em] text-mute mb-3">{label}</p>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card label="Major CPI"   data={major}  accent="bg-ink" />
        <Card label="Minor 1 CPI" data={minor1} accent="bg-oxford" />
        <Card label="Minor 2 CPI" data={minor2} accent="bg-walnut" />
        <Card label="Honors CPI"  data={honors} accent="bg-amber-700" />
      </div>
    </div>
  );
}

// ============================================================
// COURSE ENTRY FORM
// ============================================================
const blankCourse = { code: '', name: '', credits: 6, grade: 'AA', sem: 1, tag: 'Core course' };

function CourseEntryForm({ onAdd, defaultSem }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ ...blankCourse, sem: defaultSem || 1 });
  const [err, setErr] = useState('');

  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));

  const submit = (e) => {
    e.preventDefault();
    const code = (draft.code || '').trim().toUpperCase();
    const credits = Number(draft.credits);
    const sem = Number(draft.sem);
    if (!code) { setErr('Course code is required.'); return; }
    if (!(credits > 0)) { setErr('Credits must be greater than 0.'); return; }
    if (!(sem >= 1 && sem <= 8)) { setErr('Semester must be 1 – 8.'); return; }
    setErr('');
    onAdd({
      code,
      name: (draft.name || '').trim(),
      credits,
      grade: draft.grade,
      sem,
      tag: draft.tag,
    });
    setDraft((d) => ({ ...blankCourse, sem: d.sem, tag: d.tag }));
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full bg-white border border-dashed border-border-warm hover:border-oxford text-mute hover:text-ink rounded-lg py-4 text-sm transition flex items-center justify-center gap-2"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
        Log a course
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="bg-white border border-border-warm rounded-lg p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-serif text-lg text-ink">New course</h3>
        <button type="button" onClick={() => setOpen(false)} className="text-xs text-mute hover:text-ink">Close</button>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-12 gap-3">
        <div className="md:col-span-2">
          <label className={labelCls}>Code</label>
          <input className={`${inputCls} font-mono uppercase`} value={draft.code} onChange={(e) => set('code', e.target.value)} placeholder="EE350" autoFocus />
        </div>
        <div className="md:col-span-4">
          <label className={labelCls}>Name (optional)</label>
          <input className={inputCls} value={draft.name} onChange={(e) => set('name', e.target.value)} placeholder="Digital Systems" />
        </div>
        <div className="md:col-span-1">
          <label className={labelCls}>Cr</label>
          <input type="number" min="0" step="0.5" className={`${inputCls} tabular`} value={draft.credits} onChange={(e) => set('credits', e.target.value)} />
        </div>
        <div className="md:col-span-1">
          <label className={labelCls}>Sem</label>
          <select className={inputCls} value={draft.sem} onChange={(e) => set('sem', e.target.value)}>
            {[1,2,3,4,5,6,7,8].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        <div className="md:col-span-2">
          <label className={labelCls}>Grade</label>
          <select className={inputCls} value={draft.grade} onChange={(e) => set('grade', e.target.value)}>
            {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>
        <div className="md:col-span-2">
          <label className={labelCls}>Tag</label>
          <select className={inputCls} value={draft.tag} onChange={(e) => set('tag', e.target.value)}>
            {TAGS.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
      </div>
      {err && <p className="text-xs text-red-700 mt-3">{err}</p>}
      <div className="mt-5 flex justify-end">
        <button type="submit" className={btnPrimary}>Add course</button>
      </div>
    </form>
  );
}

// ============================================================
// COURSE ROW (display + inline edit)
// ============================================================
function CourseRow({ course, onUpdate, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(course);

  useEffect(() => { setDraft(course); }, [course]);

  const tagBadge = (tag) => {
    const base = 'inline-block px-2 py-0.5 rounded text-[10px] font-medium uppercase tracking-wider';
    switch (tag) {
      case 'Core course':         return `${base} bg-ink/10 text-ink`;
      case 'Department elective': return `${base} bg-oxford/10 text-oxford`;
      case 'Institute elective':  return `${base} bg-emerald-700/10 text-emerald-800`;
      case 'HASMED elective':     return `${base} bg-walnut/10 text-walnut`;
      case 'Flexible elective':   return `${base} bg-amber-700/10 text-amber-800`;
      case 'Minor 1':             return `${base} bg-blue-700/10 text-blue-800`;
      case 'Minor 2':             return `${base} bg-fuchsia-700/10 text-fuchsia-800`;
      case 'Honors':              return `${base} bg-yellow-700/10 text-yellow-800`;
      case 'ALC':                 return `${base} bg-mute/10 text-mute`;
      default:                    return `${base} bg-mute/10 text-mute`;
    }
  };

  if (editing) {
    const save = () => {
      const code = (draft.code || '').trim().toUpperCase();
      if (!code || !(Number(draft.credits) > 0) || !(Number(draft.sem) >= 1 && Number(draft.sem) <= 8)) return;
      onUpdate(course.id, {
        code,
        name: (draft.name || '').trim(),
        credits: Number(draft.credits),
        sem: Number(draft.sem),
        grade: draft.grade,
        tag: draft.tag,
      });
      setEditing(false);
    };
    return (
      <div className="grid grid-cols-2 md:grid-cols-12 gap-2 px-4 py-3 bg-cream/40 border-y border-border-warm items-center">
        <input className={`${inputCls} font-mono uppercase md:col-span-2`} value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value })} />
        <input className={`${inputCls} md:col-span-3`} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Name" />
        <input type="number" min="0" step="0.5" className={`${inputCls} tabular md:col-span-1`} value={draft.credits} onChange={(e) => setDraft({ ...draft, credits: e.target.value })} />
        <select className={`${inputCls} md:col-span-1`} value={draft.sem} onChange={(e) => setDraft({ ...draft, sem: e.target.value })}>
          {[1,2,3,4,5,6,7,8].map((n) => <option key={n} value={n}>S{n}</option>)}
        </select>
        <select className={`${inputCls} md:col-span-1`} value={draft.grade} onChange={(e) => setDraft({ ...draft, grade: e.target.value })}>
          {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
        <select className={`${inputCls} md:col-span-2`} value={draft.tag} onChange={(e) => setDraft({ ...draft, tag: e.target.value })}>
          {TAGS.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <div className="md:col-span-2 flex gap-1 justify-end">
          <button onClick={save} className="px-3 py-1.5 rounded text-xs font-medium bg-ink text-parchment hover:bg-oxford">Save</button>
          <button onClick={() => { setDraft(course); setEditing(false); }} className="px-3 py-1.5 rounded text-xs font-medium text-mute hover:text-ink">Cancel</button>
        </div>
      </div>
    );
  }

  const shortTag =
    course.tag === 'Department elective' ? 'Dept' :
    course.tag === 'Institute elective' ? 'Inst' :
    course.tag === 'HASMED elective' ? 'HASMED' :
    course.tag === 'Flexible elective' ? 'Flex' :
    course.tag === 'Core course' ? 'Core' :
    course.tag;

  return (
    <div className="grid grid-cols-12 gap-2 px-4 py-3 items-center group hover:bg-cream/40 transition">
      <div className="col-span-2 font-mono text-sm text-ink">{course.code}</div>
      <div className="col-span-4 text-sm text-ink truncate">{course.name || <span className="text-mute italic">Untitled</span>}</div>
      <div className="col-span-1 text-sm tabular text-ink">{course.credits}</div>
      <div className="col-span-1 text-sm tabular">
        <span className={`font-mono ${course.grade === 'Ungraded' ? 'text-mute' : 'text-ink font-medium'}`}>
          {course.grade === 'Ungraded' ? '—' : course.grade}
        </span>
      </div>
      <div className="col-span-2">
        <span className={tagBadge(course.tag)}>{shortTag}</span>
      </div>
      <div className="col-span-2 flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition">
        <button onClick={() => setEditing(true)} className="text-xs text-mute hover:text-ink px-2 py-1 rounded hover:bg-white">Edit</button>
        <button onClick={() => onDelete(course.id)} className="text-xs text-mute hover:text-red-700 px-2 py-1 rounded hover:bg-white">Delete</button>
      </div>
    </div>
  );
}

// ============================================================
// SEMESTER BLOCK
// ============================================================
function SemesterBlock({ sem, courses, cumulativeCourses, onUpdate, onDelete }) {
  const semCourses = courses.filter((c) => c.sem === sem);

  const spi = useMemo(() => {
    let w = 0, t = 0;
    for (const c of semCourses) {
      if (c.tag === 'ALC') continue;
      const p = gradePoints(c.grade);
      if (p === null) continue;
      w += p * Number(c.credits);
      t += Number(c.credits);
    }
    return t === 0 ? null : w / t;
  }, [semCourses]);

  const cpiUpToSem = useMemo(() => {
    let w = 0, t = 0;
    for (const c of cumulativeCourses) {
      if (c.tag === 'ALC') continue;
      const p = gradePoints(c.grade);
      if (p === null) continue;
      w += p * Number(c.credits);
      t += Number(c.credits);
    }
    return t === 0 ? null : w / t;
  }, [cumulativeCourses]);

  if (semCourses.length === 0) return null;
  const totalCr = sumCredits(semCourses);

  return (
    <div className="bg-white border border-border-warm rounded-lg overflow-hidden">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-border-warm bg-cream/30">
        <div className="flex items-baseline gap-3">
          <h3 className="font-serif text-xl text-ink">Semester {sem}</h3>
          <span className="text-xs text-mute tabular">{totalCr} cr · {semCourses.length} {semCourses.length === 1 ? 'course' : 'courses'}</span>
        </div>
        <div className="flex items-center gap-5 text-sm">
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-mute">SPI</div>
            <div className="font-serif text-lg text-ink tabular leading-none">{formatCPI(spi)}</div>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-mute">CPI thru S{sem}</div>
            <div className="font-serif text-lg text-ink tabular leading-none">{formatCPI(cpiUpToSem)}</div>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-12 gap-2 px-4 py-2 border-b border-border-warm bg-white text-[10px] uppercase tracking-wider text-mute font-medium">
        <div className="col-span-2">Code</div>
        <div className="col-span-4">Name</div>
        <div className="col-span-1">Cr</div>
        <div className="col-span-1">Grade</div>
        <div className="col-span-2">Tag</div>
        <div className="col-span-2"></div>
      </div>
      <div className="divide-y divide-border-warm">
        {semCourses.map((c) => (
          <CourseRow key={c.id} course={c} onUpdate={onUpdate} onDelete={onDelete} />
        ))}
      </div>
    </div>
  );
}

// ============================================================
// MAIN VIEW (Transcript)
// ============================================================
function MainView({ courses, profile, onAddCourse, onUpdateCourse, onDeleteCourse, onEnterPlayground }) {
  const usedSemesters = [...new Set(courses.map((c) => c.sem))].sort((a, b) => a - b);
  const lastSem = usedSemesters[usedSemesters.length - 1] || 1;

  const bucketProgress = PROFILE_TAGS.map((tag) => {
    const key = TAG_TO_PROFILE_KEY[tag];
    const earned = sumCredits(courses.filter((c) => c.tag === tag));
    const { min, max } = profile[key];
    return { tag, key, label: PROFILE_KEY_LABELS[key], earned, min, max };
  });

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 space-y-8">
      <CPIDashboard courses={courses} label="Current Standing" />

      <div className="flex items-center justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-mute mb-1">Strategy</p>
          <h2 className="font-serif text-xl text-ink">Want to try retagging?</h2>
        </div>
        <button onClick={onEnterPlayground} className={btnPrimary}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
          Open Playground
        </button>
      </div>

      <div className="bg-white border border-border-warm rounded-lg p-5">
        <p className="text-[11px] uppercase tracking-[0.2em] text-mute mb-4">Requirement progress</p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {bucketProgress.map((b) => {
            const pct = b.max > 0 ? Math.min(100, (b.earned / b.max) * 100) : 0;
            const status = b.earned > b.max ? 'over' : b.earned >= b.min ? 'met' : 'under';
            const barColor = status === 'over' ? 'bg-red-700' : status === 'met' ? 'bg-emerald-700' : 'bg-oxford';
            return (
              <div key={b.key}>
                <div className="flex items-baseline justify-between mb-1.5">
                  <span className="text-xs text-ink font-medium">{b.label}</span>
                  <span className="text-xs text-mute tabular">{b.earned} / {b.min}–{b.max}</span>
                </div>
                <div className="h-1.5 bg-cream rounded-full overflow-hidden">
                  <div className={`h-full ${barColor} transition-all`} style={{ width: pct + '%' }}></div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <p className="text-[11px] uppercase tracking-[0.2em] text-mute mb-3">Log courses</p>
        <CourseEntryForm onAdd={onAddCourse} defaultSem={lastSem} />
      </div>

      <div>
        <p className="text-[11px] uppercase tracking-[0.2em] text-mute mb-3">Transcript</p>
        {usedSemesters.length === 0 ? (
          <div className="bg-white border border-dashed border-border-warm rounded-lg py-16 text-center">
            <p className="text-mute text-sm">No courses logged yet. Add your first course above to begin building your transcript.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {usedSemesters.map((s) => (
              <SemesterBlock
                key={s}
                sem={s}
                courses={courses}
                cumulativeCourses={courses.filter((c) => c.sem <= s)}
                onUpdate={onUpdateCourse}
                onDelete={onDeleteCourse}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================
// PLAYGROUND: course card + bucket
// ============================================================
function PlaygroundCourseCard({ course, isCore, onTagChange, onDragStart, onDragEnd, isDragging }) {
  return (
    <div
      draggable={!isCore}
      onDragStart={!isCore ? onDragStart : undefined}
      onDragEnd={!isCore ? onDragEnd : undefined}
      className={`bg-white border border-border-warm rounded-md p-3 transition ${isCore ? 'opacity-70' : 'cursor-grab hover:border-oxford hover:shadow-sm'} ${isDragging ? 'drag-ghost' : ''}`}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="min-w-0">
          <div className="font-mono text-sm text-ink leading-tight">{course.code}</div>
          {course.name && <div className="text-[11px] text-mute truncate mt-0.5">{course.name}</div>}
        </div>
        {!isCore ? (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-mute mt-1 flex-shrink-0"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>
        ) : (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-mute mt-1 flex-shrink-0"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        )}
      </div>
      <div className="flex items-center gap-2 text-[11px] tabular">
        <span className={`font-mono px-1.5 py-0.5 rounded ${course.grade === 'Ungraded' ? 'bg-cream text-mute' : 'bg-cream text-ink font-medium'}`}>
          {course.grade === 'Ungraded' ? '—' : course.grade}
        </span>
        <span className="text-mute">{course.credits} cr</span>
        <span className="text-mute">·</span>
        <span className="text-mute">S{course.sem}</span>
      </div>
      {!isCore && (
        <select
          value={course.tag}
          onChange={(e) => onTagChange(course.id, e.target.value)}
          className="mt-2 w-full text-[11px] border border-border-warm rounded px-2 py-1 bg-white text-ink hover:border-oxford focus:outline-none focus:border-oxford"
        >
          {PLAYGROUND_TAGS.map((t) => <option key={t} value={t}>Move to: {t}</option>)}
        </select>
      )}
    </div>
  );
}

function BucketShell({ tag, courses, profile, onDropCourse, dragCourseId, isAlc, children }) {
  const [dragState, setDragState] = useState('none');
  const profileKey = TAG_TO_PROFILE_KEY[tag];
  const earned = sumCredits(courses);

  let min = 0, max = Infinity;
  if (profileKey && profile[profileKey]) {
    min = profile[profileKey].min;
    max = profile[profileKey].max;
  }

  const status = isAlc ? 'neutral' :
                 earned > max ? 'over' :
                 earned >= min ? 'met' :
                 'under';

  const accent = {
    neutral: { bar: 'bg-mute',        ring: 'border-border-warm',     label: 'text-mute' },
    under:   { bar: 'bg-oxford',      ring: 'border-border-warm',     label: 'text-oxford' },
    met:     { bar: 'bg-emerald-700', ring: 'border-emerald-700/40',  label: 'text-emerald-800' },
    over:    { bar: 'bg-red-700',     ring: 'border-red-700/40',      label: 'text-red-800' },
  }[status];

  const pct = isAlc ? 0 : (max > 0 ? Math.min(100, (earned / max) * 100) : 0);

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!dragCourseId) return;
    const alreadyHere = courses.some((c) => c.id === dragCourseId);
    if (alreadyHere || isAlc) {
      setDragState('over');
      e.dataTransfer.dropEffect = 'move';
      return;
    }
    if (earned >= max) {
      setDragState('reject');
      e.dataTransfer.dropEffect = 'none';
    } else {
      setDragState('over');
      e.dataTransfer.dropEffect = 'move';
    }
  };
  const handleDragLeave = () => setDragState('none');
  const handleDrop = (e) => {
    e.preventDefault();
    setDragState('none');
    const id = e.dataTransfer.getData('text/plain');
    if (id) onDropCourse(id, tag);
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`bg-white border ${accent.ring} rounded-lg overflow-hidden transition ${dragState === 'over' ? 'drag-over' : dragState === 'reject' ? 'drag-over-reject' : ''}`}
    >
      <div className="px-5 py-3.5 border-b border-border-warm bg-cream/20">
        <div className="flex items-baseline justify-between mb-2 gap-3">
          <div className="flex items-baseline gap-3 min-w-0">
            <h3 className="font-serif text-lg text-ink truncate">{tag}</h3>
            {!isAlc && status === 'met' && (
              <span className="text-[10px] uppercase tracking-wider text-emerald-800 font-medium">Requirement met</span>
            )}
            {!isAlc && status === 'over' && (
              <span className="text-[10px] uppercase tracking-wider text-red-800 font-medium">Over capacity</span>
            )}
            {isAlc && (
              <span className="text-[10px] uppercase tracking-wider text-mute font-medium">Excluded from CPI</span>
            )}
          </div>
          <div className={`text-sm tabular font-medium ${accent.label} flex-shrink-0`}>
            {isAlc ? `${earned} cr` : `${earned} / ${min}–${max} cr`}
          </div>
        </div>
        {!isAlc && (
          <div className="h-1.5 bg-cream rounded-full overflow-hidden">
            <div className={`h-full ${accent.bar} transition-all`} style={{ width: pct + '%' }}></div>
          </div>
        )}
      </div>
      <div className="p-4 min-h-[100px]">
        {courses.length === 0 ? (
          <div className="text-xs text-mute italic py-6 text-center">
            Drop courses here, or use the dropdown on any card to move it.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {children}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================
// PLAYGROUND VIEW
// ============================================================
function PlaygroundView({ courses, profile, onMoveCourse, onSave, onRevert, onDiscard }) {
  const [dragCourseId, setDragCourseId] = useState(null);

  const grouped = useMemo(() => {
    const g = {};
    for (const t of PLAYGROUND_TAGS) g[t] = [];
    for (const c of courses) {
      if (c.tag === 'Core course') continue;
      if (!g[c.tag]) g[c.tag] = [];
      g[c.tag].push(c);
    }
    return g;
  }, [courses]);

  const coreCount = courses.filter((c) => c.tag === 'Core course').length;
  const coreCredits = sumCredits(courses.filter((c) => c.tag === 'Core course'));

  return (
    <div>
      {/* Live CPI + actions bar, sticky just below the outer app tab bar */}
      <div className="sticky top-[53px] z-20 bg-parchment/95 backdrop-blur-sm border-b border-border-warm">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex-1 min-w-[300px]">
              <p className="text-[11px] uppercase tracking-[0.2em] text-mute mb-2">Live CPI · changes are not saved until you click Save</p>
              <CPIDashboard courses={courses} />
            </div>
            <div className="flex flex-col gap-2">
              <button onClick={onSave} className={btnPrimary}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
                Save changes
              </button>
              <div className="flex gap-2">
                <button onClick={onRevert} className={btnSecondary}>Revert</button>
                <button onClick={onDiscard} className={btnGhost}>Discard</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-8 space-y-4">
        {coreCount > 0 && (
          <div className="bg-cream/40 border border-border-warm rounded-lg px-5 py-3 flex items-center gap-3">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-mute flex-shrink-0"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            <p className="text-xs text-mute">
              <span className="font-medium text-ink">{coreCount} Core course{coreCount === 1 ? '' : 's'}</span> ({coreCredits} credits) are locked and hidden from Playground. They still count toward your Major CPI above.
            </p>
          </div>
        )}

        {PLAYGROUND_TAGS.map((tag) => (
          <BucketShell
            key={tag}
            tag={tag}
            courses={grouped[tag] || []}
            profile={profile}
            dragCourseId={dragCourseId}
            isAlc={tag === 'ALC'}
            onDropCourse={onMoveCourse}
          >
            {(grouped[tag] || []).map((c) => (
              <PlaygroundCourseCard
                key={c.id}
                course={c}
                isCore={false}
                isDragging={dragCourseId === c.id}
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', c.id);
                  e.dataTransfer.effectAllowed = 'move';
                  setDragCourseId(c.id);
                }}
                onDragEnd={() => setDragCourseId(null)}
                onTagChange={onMoveCourse}
              />
            ))}
          </BucketShell>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// PLANNER ROOT
// ============================================================
export default function DegreePlanner() {
  const initialLoad = useRef(loadState()).current;

  const [mode, setMode]       = useState(initialLoad ? 'main' : 'setup');
  const [profile, setProfile] = useState(initialLoad?.profile || DEFAULT_PROFILE);
  const [courses, setCourses] = useState(initialLoad?.courses || []);
  const [snapshot, setSnapshot] = useState(null);
  const [modal, setModal]     = useState(null);
  const [toast, setToast]     = useState(null);
  const [editingProfile, setEditingProfile] = useState(false);

  useEffect(() => {
    if (mode === 'playground') return;
    saveState(profile, courses);
  }, [profile, courses, mode]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  // ---- course CRUD
  const addCourse = (c) => setCourses((prev) => [...prev, { ...c, id: newId() }]);
  const updateCourse = (id, patch) =>
    setCourses((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const deleteCourse = (id) => {
    const c = courses.find((x) => x.id === id);
    if (!c) return;
    setModal({
      title: 'Delete this course?',
      message: `${c.code}${c.name ? ' — ' + c.name : ''} will be removed from your transcript.`,
      confirmLabel: 'Delete',
      danger: true,
      onConfirm: () => {
        setCourses((prev) => prev.filter((x) => x.id !== id));
        setModal(null);
        setToast({ type: 'info', message: 'Course removed.' });
      },
    });
  };

  // ---- playground ops
  const enterPlayground = () => {
    if (courses.length === 0) {
      setToast({ type: 'error', message: 'Add some courses before opening Playground.' });
      return;
    }
    setSnapshot(JSON.parse(JSON.stringify(courses)));
    setMode('playground');
  };
  const savePlayground = () => {
    setSnapshot(null);
    setMode('main');
    setToast({ type: 'success', message: 'Playground changes saved.' });
  };
  const revertPlayground = () => {
    if (!snapshot) return;
    setCourses(JSON.parse(JSON.stringify(snapshot)));
    setToast({ type: 'info', message: 'Reverted to snapshot.' });
  };
  const discardPlayground = () => {
    setModal({
      title: 'Discard playground changes?',
      message: 'All retags made in this session will be lost.',
      confirmLabel: 'Discard',
      danger: true,
      onConfirm: () => {
        if (snapshot) setCourses(JSON.parse(JSON.stringify(snapshot)));
        setSnapshot(null);
        setMode('main');
        setModal(null);
      },
    });
  };

  // ---- tag move (used by both DnD drop and dropdown)
  const moveCourseTag = (courseId, newTag) => {
    setCourses((prev) => {
      const course = prev.find((c) => c.id === courseId);
      if (!course) return prev;
      if (course.tag === newTag) return prev;
      if (course.tag === 'Core course') {
        setToast({ type: 'error', message: 'Core courses cannot be retagged in Playground.' });
        return prev;
      }
      if (newTag === 'Core course') {
        setToast({ type: 'error', message: 'Cannot move courses into Core in Playground.' });
        return prev;
      }
      if (newTag !== 'ALC') {
        const profileKey = TAG_TO_PROFILE_KEY[newTag];
        if (profileKey) {
          const { max } = profile[profileKey];
          const currentInBucket = prev
            .filter((c) => c.tag === newTag && c.id !== courseId)
            .reduce((s, c) => s + Number(c.credits || 0), 0);
          const newTotal = currentInBucket + Number(course.credits || 0);
          if (newTotal > max) {
            setToast({ type: 'error', message: `Can't move — ${newTag} would hit ${newTotal} cr (max ${max}).` });
            return prev;
          }
        }
      }
      return prev.map((c) => (c.id === courseId ? { ...c, tag: newTag } : c));
    });
  };

  // ---- import / export / clear
  const exportData = () => {
    try {
      const payload = { version: 1, profile, courses, exportedAt: new Date().toISOString() };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'my_degree_plan.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setToast({ type: 'success', message: 'Exported my_degree_plan.json' });
    } catch (e) {
      setToast({ type: 'error', message: 'Export failed.' });
    }
  };

  const importData = (file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (!parsed || typeof parsed !== 'object' || !parsed.profile || !Array.isArray(parsed.courses)) {
          throw new Error('Invalid file format');
        }
        for (const k of Object.keys(DEFAULT_PROFILE)) {
          if (!parsed.profile[k] || typeof parsed.profile[k].min !== 'number' || typeof parsed.profile[k].max !== 'number') {
            throw new Error(`Profile is missing or malformed: ${k}`);
          }
        }
        setModal({
          title: 'Replace all current data?',
          message: `Loading this file will overwrite your current profile and ${courses.length} course record(s) with ${parsed.courses.length} from the file.`,
          confirmLabel: 'Replace',
          danger: true,
          onConfirm: () => {
            const withIds = parsed.courses.map((c) => ({ ...c, id: c.id || newId() }));
            setProfile(parsed.profile);
            setCourses(withIds);
            setMode('main');
            setSnapshot(null);
            setEditingProfile(false);
            setModal(null);
            setToast({ type: 'success', message: 'Data imported.' });
          },
        });
      } catch (err) {
        setToast({ type: 'error', message: 'Import failed: ' + err.message });
      }
    };
    reader.onerror = () => setToast({ type: 'error', message: 'Could not read file.' });
    reader.readAsText(file);
  };

  const clearAllData = () => {
    setModal({
      title: 'Clear all data?',
      message: 'This permanently deletes your profile, all course records, and resets the app to first-run state. Consider exporting a backup first. This cannot be undone.',
      confirmLabel: 'Clear everything',
      danger: true,
      onConfirm: () => {
        try { localStorage.removeItem(STORAGE_KEY); } catch {}
        setProfile(DEFAULT_PROFILE);
        setCourses([]);
        setSnapshot(null);
        setMode('setup');
        setEditingProfile(false);
        setModal(null);
        setToast({ type: 'info', message: 'All data cleared.' });
      },
    });
  };

  const handleSetMode = (m) => {
    if (mode === 'playground' && m !== 'playground') {
      discardPlayground();
      return;
    }
    if (m === 'playground') {
      enterPlayground();
      return;
    }
    setMode(m);
  };

  const hasData = !!initialLoad || courses.length > 0 || mode !== 'setup';

  return (
    <div className="min-h-screen bg-parchment text-ink font-sans">
      <Header
        mode={editingProfile ? 'setup' : mode}
        onSetMode={handleSetMode}
        onSettings={() => setEditingProfile(true)}
        onExport={exportData}
        onImport={importData}
        onClear={clearAllData}
        hasData={hasData}
      />

      {(mode === 'setup' || editingProfile) && (
        <ProfileSetup
          initial={profile}
          isFirstTime={mode === 'setup' && !editingProfile}
          onSave={(p) => {
            setProfile(p);
            setEditingProfile(false);
            if (mode === 'setup') setMode('main');
            setToast({ type: 'success', message: editingProfile ? 'Requirements updated.' : 'Profile saved. Start logging courses!' });
          }}
          onCancel={() => setEditingProfile(false)}
        />
      )}

      {!editingProfile && mode === 'main' && (
        <MainView
          courses={courses}
          profile={profile}
          onAddCourse={addCourse}
          onUpdateCourse={updateCourse}
          onDeleteCourse={deleteCourse}
          onEnterPlayground={enterPlayground}
        />
      )}

      {!editingProfile && mode === 'playground' && (
        <PlaygroundView
          courses={courses}
          profile={profile}
          onMoveCourse={moveCourseTag}
          onSave={savePlayground}
          onRevert={revertPlayground}
          onDiscard={discardPlayground}
        />
      )}

      <Modal
        open={!!modal}
        title={modal?.title}
        message={modal?.message}
        confirmLabel={modal?.confirmLabel}
        danger={modal?.danger}
        onConfirm={modal?.onConfirm}
        onCancel={() => setModal(null)}
      />
      <Toast toast={toast} />

      <footer className="max-w-7xl mx-auto px-6 py-10 text-center text-xs text-mute border-t border-border-warm/60 mt-12">
        <p>BTech Degree Planner · Data stays in your browser.</p>
      </footer>
    </div>
  );
}
