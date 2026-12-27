import {
  Bookmark,
  FileBarChart2,
  MessageSquareQuote,
  PlusCircle,
  Settings,
  Video,
} from 'lucide-react';
import type { SidebarSection } from '../types/interview';

interface SidebarProps {
  activeSection: SidebarSection;
  onSelectSection: (section: SidebarSection) => void;
  savedRolesCount: number;
  pastReportsCount: number;
  candidateName: string;
}

export function Sidebar({
  activeSection,
  onSelectSection,
  savedRolesCount,
  pastReportsCount,
  candidateName,
}: SidebarProps) {
  const navItems: Array<{
    id: SidebarSection;
    label: string;
    icon: typeof PlusCircle;
    count?: number;
  }> = [
    { id: 'new-interview', label: 'New Interview', icon: PlusCircle },
    { id: 'saved-roles', label: 'Saved Roles', icon: Bookmark, count: savedRolesCount },
    { id: 'past-reports', label: 'Past Reports', icon: FileBarChart2, count: pastReportsCount },
    { id: 'feedback-bank', label: 'Upgraded Answers', icon: MessageSquareQuote },
    { id: 'settings', label: 'Studio Settings', icon: Settings },
  ];

  return (
    <aside className="w-60 shrink-0 bg-white border-r border-slate-200 flex flex-col justify-between min-h-screen select-none no-print">
      <div>
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-100">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white shrink-0">
            <Video className="w-4 h-4" />
          </div>
          <span className="font-display font-bold text-slate-900 tracking-tight text-base whitespace-nowrap">
            MockAI Studio
          </span>
        </div>

        <nav className="p-3 space-y-1" aria-label="Workspace Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      isActive ? 'text-indigo-100' : 'text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-slate-100 flex items-center gap-3">
        <img
          src="/src/assets/images/candidate_profile_avatar_1797529303755.jpg"
          alt={candidateName}
          referrerPolicy="no-referrer"
          className="w-9 h-9 rounded-full object-cover bg-slate-100 border border-slate-200 shrink-0"
        />
        <div className="min-w-0">
          <div className="text-sm font-medium text-slate-900 truncate">{candidateName}</div>
          <div className="text-xs text-slate-500 truncate">Candidate Mode</div>
        </div>
      </div>
    </aside>
  );
}
