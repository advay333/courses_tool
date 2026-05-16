import React, { useState } from 'react';
import { GraduationCap, BookOpen } from 'lucide-react';
import CourseExplorer from './CourseExplorer';
import DegreePlanner from './DegreePlanner';

export default function App() {
  const [tab, setTab] = useState(() => {
    try {
      return localStorage.getItem('app_tab') || 'explorer';
    } catch {
      return 'explorer';
    }
  });

  const switchTab = (t) => {
    setTab(t);
    try { localStorage.setItem('app_tab', t); } catch {}
  };

  return (
    <div className="min-h-screen">
      <div className="bg-white border-b border-gray-200 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 md:px-6 py-2.5 flex items-center justify-between gap-4">
          <div className="text-sm font-semibold text-gray-800">IITB Course Tools</div>
          <div className="flex gap-1 p-0.5 bg-gray-100 rounded-md">
            <TabButton active={tab === 'explorer'} onClick={() => switchTab('explorer')} icon={<BookOpen className="h-3.5 w-3.5" />}>
              Course Explorer
            </TabButton>
            <TabButton active={tab === 'planner'} onClick={() => switchTab('planner')} icon={<GraduationCap className="h-3.5 w-3.5" />}>
              Degree Planner
            </TabButton>
          </div>
        </div>
      </div>

      {tab === 'explorer' ? <CourseExplorer /> : <DegreePlanner />}
    </div>
  );
}

function TabButton({ active, onClick, icon, children }) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded transition ${
        active
          ? 'bg-white shadow-sm text-blue-900 font-medium'
          : 'text-gray-600 hover:text-gray-900'
      }`}
    >
      {icon}
      {children}
    </button>
  );
}
