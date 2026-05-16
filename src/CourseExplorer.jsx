import React, { useState, useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, Legend,
  ResponsiveContainer, CartesianGrid,
} from 'recharts';
import { ChevronDown, ChevronUp, Search, X, Filter, AlertCircle, ArrowRight } from 'lucide-react';
import rawData from './master_dashboard.json';

// Mapping from terminal.txt: department name → list of course-code prefixes
// owned by that department. Some prefixes (notably GP) appear under more than
// one department; that's allowed — those courses are "own-department" for
// whichever of the two majors the user picks.
const DEPT_PREFIXES = {
  'Aerospace Engineering': ['AE', 'AES'],
  'Biosciences and Bioengineering': ['BS', 'BT', 'BM', 'BB', 'BBS'],
  'Civil Engineering': ['CE', 'CES'],
  'Chemistry': ['CH', 'CHS'],
  'Chemical Engineering': ['CL', 'CLS'],
  'Centre for Climate Studies': ['CM', 'CMS'],
  'Computer Science and Engineering': ['CS', 'CSS'],
  'Koita Centre for Digital Health': ['DH'],
  'Centre for Machine Intelligence and Data Science': ['DS'],
  'Economics': ['EC'],
  'Electrical Engineering': ['EE', 'EES'],
  'Energy Science and Engineering': ['EN', 'ENS'],
  'Desai Sethi School of Entrepreneurship': ['ENT'],
  'Environmental Science and Engineering': ['ES', 'ESS'],
  'Centre for Educational Technology': ['ET', 'ETS'],
  'Centre of Studies in Resources Engineering': ['GNR', 'NR'],
  'Applied Geophysics': ['GP'],
  'Earth Sciences': ['GS', 'GP', 'GSS'],
  'Humanities and Social Sciences': ['HS', 'HSS'],
  'IDC School of Design': ['ID', 'DE', 'DEP'],
  'Industrial Engineering and Operations Research': ['IE', 'IES'],
  'Mathematics / ASI': ['MA', 'SI', 'MAS'],
  'Mechanical Engineering': ['ME', 'MES', 'MS'],
  'Shailesh J. Mehta School of Management': ['MG', 'MGT', 'MNG', 'SOM', 'IWE', 'MGS'],
  'Materials, Manufacturing, and Modelling': ['MMM'],
  'Metallurgical Engineering and Materials Science': ['MM', 'MMS'],
  'Physics': ['PH', 'PHS'],
  'Ashank Desai Centre for Policy Studies': ['PS', 'PSS'],
  'Centre for Systems and Control': ['SC', 'SCS'],
  'Centre for Technology Alternatives for Rural Areas': ['TD', 'TDE', 'TDO'],
  'Centre for Urban Science and Engineering': ['US', 'USS'],
};
const ALL_DEPT_NAMES = Object.keys(DEPT_PREFIXES).sort();

const VIEW_ALL = '__ALL__';
const DEPT_PREF_KEY = 'course_explorer_dept';
const NO_TAG = '__NO_TAG__';

function isAdvancedCourse(course) {
  if (!course.tag) return false;
  return course.tag.replace(/\.$/, '').trim() === 'Advanced Course';
}
function hasNoTag(course) {
  return !course.tag || !course.tag.trim();
}
// Normalize a course code so the user can type any of "CS794", "CS 794",
// "cs 794", "cs794" and they all compare equal.
function normalizeCode(s) {
  return (s || '').toString().toLowerCase().replace(/\s+/g, '');
}

// Standard IITB grades in display order
const GRADE_ORDER = ['AA', 'AB', 'BB', 'BC', 'CC', 'CD', 'DD', 'FR', 'II', 'AP', 'W'];

// Natural sort for slot codes like "1A", "2A", "10A", "L1", "X1", "XC"
function slotCmp(a, b) {
  const groupOf = (s) => (/^\d/.test(s) ? 0 : s.startsWith('L') ? 1 : 2);
  const ga = groupOf(a), gb = groupOf(b);
  if (ga !== gb) return ga - gb;
  const numOf = (s) => {
    const m = s.match(/^[A-Z]*(\d+)/);
    return m ? parseInt(m[1], 10) : 999;
  };
  const na = numOf(a), nb = numOf(b);
  if (na !== nb) return na - nb;
  return a.localeCompare(b);
}

function aggregateGrades(course, semFilter) {
  const counts = {};
  const addFrom = (sem) => {
    const sd = course[sem];
    if (!sd || !sd.grades) return;
    for (const [g, c] of Object.entries(sd.grades)) {
      counts[g] = (counts[g] || 0) + c;
    }
  };
  if (semFilter === 'Autumn') addFrom('Autumn');
  else if (semFilter === 'Spring') addFrom('Spring');
  else { addFrom('Autumn'); addFrom('Spring'); }
  return counts;
}

function computeMetrics(grades) {
  let total = 0, aa = 0, ab = 0, fr = 0;
  for (const [g, c] of Object.entries(grades)) {
    total += c;
    if (g === 'AA') aa += c;
    if (g === 'AB') ab += c;
    if (g === 'FR') fr += c;
  }
  return {
    total,
    pctAA: total > 0 ? (aa / total) * 100 : 0,
    pctABPlus: total > 0 ? ((aa + ab) / total) * 100 : 0,
    pctFR: total > 0 ? (fr / total) * 100 : 0,
  };
}

export default function CourseExplorer() {
  // The pre-filter setting. null = show starter page; VIEW_ALL = no pre-filter;
  // a department name = apply own-dept + non-advanced-from-others rule.
  const [selectedDept, setSelectedDept] = useState(() => {
    try { return localStorage.getItem(DEPT_PREF_KEY) || null; } catch { return null; }
  });
  const updateSelectedDept = (val) => {
    setSelectedDept(val);
    try {
      if (val === null) localStorage.removeItem(DEPT_PREF_KEY);
      else localStorage.setItem(DEPT_PREF_KEY, val);
    } catch {}
  };

  if (!selectedDept) {
    return <StarterPage onSelect={updateSelectedDept} />;
  }
  return <ExplorerDashboard selectedDept={selectedDept} onChangeDept={() => updateSelectedDept(null)} />;
}

function StarterPage({ onSelect }) {
  const [picked, setPicked] = useState('');

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-lg shadow-sm p-7 md:p-9">
        <h1 className="text-2xl md:text-3xl font-bold text-blue-900 mb-2">Welcome to Course Explorer</h1>
        <p className="text-gray-600 text-sm leading-relaxed mb-6">
          Pick your department of major. You&rsquo;ll see every course offered by that department, plus non-advanced courses from other departments &mdash; the typical set you can actually enroll in.
        </p>

        <label className="block text-xs font-medium text-gray-500 mb-1.5 uppercase tracking-wider">
          Department of Major
        </label>
        <select
          value={picked}
          onChange={(e) => setPicked(e.target.value)}
          className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 mb-3"
        >
          <option value="">&mdash; Select &mdash;</option>
          {ALL_DEPT_NAMES.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>

        <button
          disabled={!picked}
          onClick={() => onSelect(picked)}
          className="w-full bg-blue-900 text-white py-2.5 rounded-md text-sm font-semibold hover:bg-blue-800 disabled:opacity-40 disabled:cursor-not-allowed transition inline-flex items-center justify-center gap-2"
        >
          Continue <ArrowRight className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3 my-5">
          <div className="flex-1 h-px bg-gray-200" />
          <span className="text-xs text-gray-400 uppercase tracking-wider">or</span>
          <div className="flex-1 h-px bg-gray-200" />
        </div>

        <button
          onClick={() => onSelect(VIEW_ALL)}
          className="w-full text-sm text-blue-700 hover:text-blue-900 hover:bg-blue-50 py-2.5 rounded-md font-medium transition border border-blue-200"
        >
          View all courses (no pre-filter)
        </button>

        <p className="text-xs text-gray-400 text-center mt-5">
          You can change this anytime from the dashboard.
        </p>
      </div>
    </div>
  );
}

function ExplorerDashboard({ selectedDept, onChangeDept }) {
  const [searchInput, setSearchInput] = useState(''); // what the user is typing
  const [searchQuery, setSearchQuery] = useState(''); // what's been committed via Search button / Enter
  const [deptFilter, setDeptFilter] = useState('All');
  const [semFilter, setSemFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [tagFilter, setTagFilter] = useState('All');
  const [slotFilter, setSlotFilter] = useState('All');
  const [minStudents, setMinStudents] = useState(0);
  const [sortConfig, setSortConfig] = useState({ key: 'courseCode', direction: 'asc' });
  const [expandedCourse, setExpandedCourse] = useState(null);

  const enriched = useMemo(() =>
    rawData.map(c => ({
      ...c,
      dept: c.courseCode && c.courseCode.includes(' ') ? c.courseCode.split(' ')[0] : c.courseCode,
      hasAutumn: !!c.Autumn,
      hasSpring: !!c.Spring,
    })),
  []);

  const { departments, types, tags, slots } = useMemo(() => {
    const d = new Set(), t = new Set(), g = new Set(), s = new Set();
    enriched.forEach(c => {
      if (c.dept) d.add(c.dept);
      if (c.type) t.add(c.type);
      if (c.tag) g.add(c.tag);
      ['Autumn', 'Spring'].forEach(sem => {
        const sd = c[sem];
        if (sd && Array.isArray(sd.slots)) sd.slots.forEach(x => s.add(x));
      });
    });
    return {
      departments: ['All', ...Array.from(d).sort()],
      types: ['All', ...Array.from(t).sort()],
      tags: ['All', ...Array.from(g).sort()],
      slots: ['All', ...Array.from(s).sort(slotCmp)],
    };
  }, [enriched]);

  const courses = useMemo(() => {
    const sems = semFilter === 'All' ? ['Autumn', 'Spring'] : [semFilter];
    return enriched.map(c => {
      const grades = aggregateGrades(c, semFilter);
      const metrics = computeMetrics(grades);
      const slotsSet = new Set();
      const profsSet = new Set();
      sems.forEach(sem => {
        const sd = c[sem];
        if (sd) {
          (sd.slots || []).forEach(x => slotsSet.add(x));
          (sd.professors || []).forEach(p => profsSet.add(p));
        }
      });
      return {
        ...c,
        agg: { grades, ...metrics },
        slotsSet,
        profsList: Array.from(profsSet),
      };
    });
  }, [enriched, semFilter]);

  // STAGE 1: pre-filter by selected department's eligibility rules.
  // Own-department courses → all visible. Other-department courses → only if
  // they are NOT tagged "Advanced Course". Missing-tag courses pass through
  // (they're not advanced as far as we can tell) and we badge them visually
  // so the user knows the tag data is missing.
  const preFiltered = useMemo(() => {
    if (selectedDept === VIEW_ALL) return courses;
    const ownPrefixes = new Set(DEPT_PREFIXES[selectedDept] || []);
    return courses.filter(
      (c) => ownPrefixes.has(c.dept) || !isAdvancedCourse(c),
    );
  }, [courses, selectedDept]);

  const filtered = useMemo(() => {
    const target = searchQuery ? normalizeCode(searchQuery) : '';
    return preFiltered.filter(c => {
      if (target && normalizeCode(c.courseCode) !== target) return false;
      if (deptFilter !== 'All' && c.dept !== deptFilter) return false;
      if (typeFilter !== 'All' && c.type !== typeFilter) return false;
      if (tagFilter !== 'All') {
        if (tagFilter === NO_TAG) {
          if (!hasNoTag(c)) return false;
        } else if (c.tag !== tagFilter) {
          return false;
        }
      }
      if (slotFilter !== 'All' && !c.slotsSet.has(slotFilter)) return false;
      if (semFilter === 'Autumn' && !c.hasAutumn) return false;
      if (semFilter === 'Spring' && !c.hasSpring) return false;
      if (minStudents > 0 && c.agg.total < minStudents) return false;
      return true;
    });
  }, [preFiltered, searchQuery, deptFilter, typeFilter, tagFilter, slotFilter, semFilter, minStudents]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    const { key, direction } = sortConfig;
    const dir = direction === 'asc' ? 1 : -1;
    arr.sort((a, b) => {
      let va, vb;
      switch (key) {
        case 'courseCode': va = a.courseCode; vb = b.courseCode; break;
        case 'total':      va = a.agg.total;  vb = b.agg.total;  break;
        case 'pctAA':      va = a.agg.pctAA;  vb = b.agg.pctAA;  break;
        case 'pctABPlus':  va = a.agg.pctABPlus; vb = b.agg.pctABPlus; break;
        case 'pctFR':      va = a.agg.pctFR;  vb = b.agg.pctFR;  break;
        default:           va = a.courseCode; vb = b.courseCode;
      }
      if (typeof va === 'string') return va.localeCompare(vb) * dir;
      return (va - vb) * dir;
    });
    return arr;
  }, [filtered, sortConfig]);

  const handleSort = (key) => {
    setSortConfig(prev => {
      if (prev.key === key) {
        return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
      }
      const numericKeys = ['total', 'pctAA', 'pctABPlus', 'pctFR'];
      return { key, direction: numericKeys.includes(key) ? 'desc' : 'asc' };
    });
  };

  const resetFilters = () => {
    setSearchInput('');
    setSearchQuery('');
    setDeptFilter('All');
    setSemFilter('All');
    setTypeFilter('All');
    setTagFilter('All');
    setSlotFilter('All');
    setMinStudents(0);
    setSortConfig({ key: 'courseCode', direction: 'asc' });
  };

  const SortHeader = ({ k, children, align = 'left' }) => (
    <th
      onClick={() => handleSort(k)}
      className={`p-3 cursor-pointer hover:bg-gray-200 select-none whitespace-nowrap ${align === 'right' ? 'text-right' : 'text-left'}`}
    >
      <span className="inline-flex items-center gap-1">
        {children}
        {sortConfig.key === k && (sortConfig.direction === 'asc'
          ? <ChevronUp className="h-3.5 w-3.5" />
          : <ChevronDown className="h-3.5 w-3.5" />)}
      </span>
    </th>
  );

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8 text-gray-800 text-left">
      <div className="max-w-7xl mx-auto">

        <header className="mb-6 flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl md:text-4xl font-bold text-blue-900">IITB Course Explorer</h1>
            <p className="text-gray-600 mt-1 text-sm md:text-base">
              Grades, professors, tags and slots across {rawData.length.toLocaleString()} courses.
            </p>
          </div>
          <div className="bg-blue-50 border border-blue-200 px-3 py-2 rounded-md flex items-center gap-3 text-sm">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-blue-700 font-semibold">
                {selectedDept === VIEW_ALL ? 'Viewing' : 'Major'}
              </div>
              <div className="text-blue-900 font-semibold max-w-[260px] truncate" title={selectedDept === VIEW_ALL ? 'All courses' : selectedDept}>
                {selectedDept === VIEW_ALL ? 'All courses' : selectedDept}
              </div>
            </div>
            <button
              onClick={onChangeDept}
              className="text-xs text-blue-700 hover:text-blue-900 font-medium underline"
            >
              Change
            </button>
          </div>
        </header>

        <div className="bg-white p-4 md:p-5 rounded-lg shadow-sm mb-4">
          <div className="flex items-center gap-2 mb-3 text-gray-700">
            <Filter className="h-4 w-4" />
            <span className="font-semibold text-sm">Filters</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-gray-500 mb-1">Search by course code</label>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSearchQuery(searchInput.trim());
                }}
                className="flex gap-2"
              >
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="e.g. CS 794, cs794, EE 101"
                    className="w-full pl-9 pr-9 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    autoComplete="off"
                    spellCheck={false}
                  />
                  {(searchInput || searchQuery) && (
                    <button
                      type="button"
                      onClick={() => { setSearchInput(''); setSearchQuery(''); }}
                      title="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 p-0.5"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
                {(() => {
                  const pending = searchInput.trim() !== searchQuery.trim();
                  return (
                    <button
                      type="submit"
                      disabled={!pending}
                      className={`px-4 py-2 rounded-md text-sm font-medium transition whitespace-nowrap inline-flex items-center gap-1.5 ${
                        pending
                          ? 'bg-blue-700 hover:bg-blue-800 text-white shadow-sm'
                          : 'bg-gray-100 text-gray-400 cursor-default'
                      }`}
                    >
                      <Search className="h-3.5 w-3.5" />
                      Search
                    </button>
                  );
                })()}
              </form>
            </div>

            <FilterSelect label="Department" value={deptFilter} onChange={setDeptFilter}
              options={departments} allLabel="All Departments" />
            <FilterSelect label="Semester" value={semFilter} onChange={setSemFilter}
              options={['All', 'Autumn', 'Spring']}
              renderOption={(v) => v === 'All' ? 'Both Semesters' : `${v} Only`} />

            <FilterSelect label="Course Type" value={typeFilter} onChange={setTypeFilter}
              options={types} allLabel="All Types" />
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Tag</label>
              <select
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="All">All Tags</option>
                {tags.filter((t) => t !== 'All').map((t) => (
                  <option key={t} value={t}>{t.replace(/\.$/, '')}</option>
                ))}
                <option value={NO_TAG}>(No tag)</option>
              </select>
            </div>
            <FilterSelect label="Slot" value={slotFilter} onChange={setSlotFilter}
              options={slots} allLabel="All Slots"
              renderOption={(v) => v === 'All' ? 'All Slots' : `Slot ${v}`} />

            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Min Students</label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={minStudents === 0 ? '' : minStudents}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === '') { setMinStudents(0); return; }
                  const n = parseInt(v, 10);
                  setMinStudents(Number.isNaN(n) ? 0 : Math.max(0, n));
                }}
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-between items-center mb-3 text-sm text-gray-600 px-1 flex-wrap gap-2">
          <span>
            Showing <b className="text-gray-900">{sorted.length.toLocaleString()}</b> of {preFiltered.length.toLocaleString()} courses
            {searchQuery && (
              <span className="ml-1 text-blue-700">
                {' '}&middot; matching <code className="font-mono bg-blue-50 px-1 py-0.5 rounded text-xs">{searchQuery}</code>
              </span>
            )}
            {selectedDept !== VIEW_ALL && (
              <span className="text-gray-400">
                {' '}&middot; {(courses.length - preFiltered.length).toLocaleString()} hidden by major pre-filter
              </span>
            )}
          </span>
          <button
            onClick={resetFilters}
            className="inline-flex items-center gap-1 text-blue-700 hover:text-blue-900 font-medium"
          >
            <X className="h-3.5 w-3.5" /> Reset
          </button>
        </div>

        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-100 text-gray-700 border-b">
                <tr>
                  <SortHeader k="courseCode">Course</SortHeader>
                  <th className="p-3 text-left">Type / Tag</th>
                  <th className="p-3 text-left whitespace-nowrap">Sem</th>
                  <SortHeader k="total" align="right">Students</SortHeader>
                  <SortHeader k="pctAA" align="right">% AA</SortHeader>
                  <SortHeader k="pctABPlus" align="right">% ≥ AB</SortHeader>
                  <SortHeader k="pctFR" align="right">% FR</SortHeader>
                </tr>
              </thead>
              <tbody>
                {sorted.map(course => {
                  const expanded = expandedCourse === course.courseCode;
                  return (
                    <React.Fragment key={course.courseCode}>
                      <tr
                        className={`border-b cursor-pointer transition-colors ${expanded ? 'bg-blue-50' : 'hover:bg-blue-50'}`}
                        onClick={() => setExpandedCourse(expanded ? null : course.courseCode)}
                      >
                        <td className="p-3">
                          <div className="font-semibold text-blue-700">{course.courseCode}</div>
                          <div className="text-xs text-gray-500 max-w-xs truncate" title={course.name}>{course.name}</div>
                        </td>
                        <td className="p-3">
                          <div className="flex flex-col gap-1">
                            <span className="text-xs text-gray-700">{course.type}</span>
                            {course.tag ? (
                              <span className="text-xs px-2 py-0.5 rounded bg-purple-100 text-purple-800 self-start">
                                {course.tag.replace(/\.$/, '')}
                              </span>
                            ) : (
                              <span
                                className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-800 self-start inline-flex items-center gap-1"
                                title="No course tag found in the data"
                              >
                                <AlertCircle className="h-3 w-3" /> Tag missing
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="flex gap-1 flex-wrap">
                            {course.hasAutumn && <span className="px-2 py-0.5 bg-orange-100 text-orange-800 rounded text-xs">Aut</span>}
                            {course.hasSpring && <span className="px-2 py-0.5 bg-green-100 text-green-800 rounded text-xs">Spr</span>}
                          </div>
                        </td>
                        <td className="p-3 text-right tabular-nums">{course.agg.total || '—'}</td>
                        <td className="p-3 text-right tabular-nums">
                          {course.agg.total ? course.agg.pctAA.toFixed(1) + '%' : '—'}
                        </td>
                        <td className="p-3 text-right tabular-nums">
                          {course.agg.total ? course.agg.pctABPlus.toFixed(1) + '%' : '—'}
                        </td>
                        <td className={`p-3 text-right tabular-nums ${course.agg.pctFR > 15 ? 'text-red-600 font-semibold' : ''}`}>
                          {course.agg.total ? course.agg.pctFR.toFixed(1) + '%' : '—'}
                        </td>
                      </tr>

                      {expanded && (
                        <tr className="bg-gray-50 border-b">
                          <td colSpan="7" className="p-6">
                            <CourseDetail course={course} />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          {sorted.length === 0 && (
            <div className="p-10 text-center text-gray-500">No courses match the current filters.</div>
          )}
        </div>

      </div>
    </div>
  );
}

function FilterSelect({ label, value, onChange, options, allLabel, renderOption }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-500 mb-1">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        {options.map(opt => (
          <option key={opt} value={opt}>
            {renderOption ? renderOption(opt) : (opt === 'All' ? (allLabel || 'All') : opt)}
          </option>
        ))}
      </select>
    </div>
  );
}

function SemesterCard({ label, color, data }) {
  if (!data) {
    return (
      <div className="p-3 rounded border border-dashed border-gray-300 text-gray-400 text-sm">
        <span className="font-semibold">{label}:</span> Not offered
      </div>
    );
  }
  const profs = data.professors || [];
  const slots = data.slots || [];
  return (
    <div className={`p-3 rounded border ${color}`}>
      <div className="font-semibold text-sm mb-2">{label}</div>
      <div className="text-xs text-gray-700 mb-1">
        <span className="font-medium text-gray-900">Professors: </span>
        {profs.length ? profs.join(', ') : <span className="text-gray-400">—</span>}
      </div>
      <div className="text-xs text-gray-700">
        <span className="font-medium text-gray-900">Slots: </span>
        {slots.length
          ? slots.map(s => (
              <span key={s} className="inline-block px-1.5 py-0.5 mr-1 bg-white border border-gray-200 rounded text-[11px] font-mono">{s}</span>
            ))
          : <span className="text-gray-400">—</span>}
      </div>
      {!data.grades && (
        <div className="text-xs text-gray-500 italic mt-2">Grade data not available</div>
      )}
    </div>
  );
}

function CourseDetail({ course }) {
  const chartData = useMemo(() => {
    return GRADE_ORDER.map(grade => ({
      name: grade,
      Autumn: course.Autumn && course.Autumn.grades ? (course.Autumn.grades[grade] || 0) : 0,
      Spring: course.Spring && course.Spring.grades ? (course.Spring.grades[grade] || 0) : 0,
    })).filter(d => d.Autumn > 0 || d.Spring > 0);
  }, [course]);

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-bold text-base md:text-lg text-gray-900">
          {course.courseCode}: {course.name}
        </h3>
        <div className="text-sm text-gray-600 mt-1">
          <span>{course.type}</span>
          {course.tag && <> · <span>{course.tag.replace(/\.$/, '')}</span></>}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-3">
        <SemesterCard label="Autumn" color="border-orange-300 bg-orange-50" data={course.Autumn} />
        <SemesterCard label="Spring" color="border-green-300 bg-green-50" data={course.Spring} />
      </div>

      {chartData.length > 0 ? (
        <div className="bg-white p-3 rounded border border-gray-200">
          <h4 className="text-center font-semibold mb-2 text-sm">Grade Distribution</h4>
          <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer>
              <BarChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
                <XAxis dataKey="name" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Legend />
                {course.Autumn?.grades && <Bar dataKey="Autumn" fill="#f97316" radius={[4, 4, 0, 0]} />}
                {course.Spring?.grades && <Bar dataKey="Spring" fill="#22c55e" radius={[4, 4, 0, 0]} />}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : (
        <div className="text-center text-gray-400 italic py-4 bg-white rounded border border-gray-200">
          No grade data available for this course.
        </div>
      )}
    </div>
  );
}
