import type { ReactNode } from 'react';
import { Settings, Sliders, Download, Upload, User, ChevronLeft, ChevronRight } from 'lucide-react';

interface SidebarNavProps {
  onSelect: (panel: string) => void;
  activePanel?: string;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  panelContent?: ReactNode;
}

export default function SidebarNav({
  onSelect,
  activePanel,
  collapsed = false,
  onToggleCollapse,
  panelContent,
}: SidebarNavProps) {
  const navItems = [
    { key: 'avatars', icon: <img src="/avatar.png" alt="Avatar" className="w-full h-full object-cover" />, label: 'Avatars', avatar: true },
    { key: 'adjust', icon: <Sliders className="w-6 h-6" />, label: 'Adjust' },
    { key: 'import', icon: <Download className="w-6 h-6" />, label: 'Import' },
    { key: 'export', icon: <Upload className="w-6 h-6" />, label: 'Export' },
  ];
  const bottomItems = [
    { key: 'settings', icon: <Settings className="w-6 h-6" />, label: 'Settings' },
    { key: 'profile', icon: <User className="w-6 h-6" />, label: 'Profile' },
  ];

  const collapsedAsideClasses =
    "pointer-events-auto flex h-full w-16 flex-col items-center rounded-3xl px-0 py-4 text-white gap-4";
  const expandedAsideClasses =
    "pointer-events-auto flex h-full w-20 flex-col items-center rounded-l-3xl rounded-r-none border border-[rgba(255, 255, 255, 0.08)] border-r-0 bg-[rgba(0,40,120,0.9)] px-3 py-5 text-white shadow-xl backdrop-blur-md gap-4";

  return (
    <div className="pointer-events-none flex h-full items-start gap-0 px-4 pt-4 pb-24">
      <aside
        className={`${collapsed ? collapsedAsideClasses : expandedAsideClasses} transition-all duration-300 ${collapsed ? '' : ''}`}
      >
        {onToggleCollapse && (
          <button
            type="button"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={onToggleCollapse}
            className={`mb-6 flex h-10 w-10 items-center justify-center rounded-full transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-2 ${
              collapsed
                ? 'bg-[rgba(0,40,120,0.9)] text-white shadow-lg hover:bg-[rgba(0,40,120,0.8)]'
                : 'bg-white/10 text-white hover:bg-white/20 focus-visible:ring-offset-transparent'
            }`}
          >
            {collapsed ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
          </button>
        )}
        {navItems.map(({ key, icon, label, avatar }) => (
          <div
            key={key}
            className={`flex flex-col items-center mb-4 cursor-pointer group transition-all ${activePanel === key ? 'drop-shadow-lg' : ''}`}
            onClick={() => onSelect(key)}
          >
            <div
              className={`w-12 h-12 rounded-full flex items-center justify-center mb-1 transition-all
                ${avatar
                  ? 'overflow-hidden bg-gray-700'
                  : collapsed
                    ? 'bg-[rgba(0,40,120,0.9)] text-white shadow-lg'
                    : 'bg-white text-gray-800'}
                ${activePanel === key ? 'ring-2 ring-blue-400 ring-offset-2' : collapsed ? 'hover:bg-[rgba(0,40,120,0.75)]' : 'hover:ring-2 hover:ring-blue-400 hover:ring-offset-2'}`}
            >
              {icon}
            </div>
            <div
              className={`text-[12px] font-semibold tracking-wide transition-all duration-200 ${
                collapsed
                  ? 'mt-2 text-white/90'
                  : 'mt-1 text-gray-200 group-hover:text-blue-300'
              }`}
            >
              {label}
            </div>
          </div>
        ))}
        <div className="flex w-full flex-1 flex-col justify-end mt-4">
          <div className={`mx-auto my-4 h-px w-10 border-t border-dashed border-gray-500 ${collapsed ? 'opacity-0' : 'opacity-30'}`} />
          {bottomItems.map(({ key, icon, label }) => (
            <div
              key={key}
              className={`mb-3 flex cursor-pointer flex-col items-center group transition-all ${activePanel === key ? 'drop-shadow-lg' : ''}`}
              onClick={() => onSelect(key)}
            >
              <div
                className={`mb-1 flex h-12 w-12 items-center justify-center rounded-full transition-all ${
                  collapsed
                    ? 'bg-[rgba(0,40,120,0.9)] text-white shadow-lg hover:bg-[rgba(0,40,120,0.75)]'
                    : 'bg-white text-gray-800 hover:ring-2 hover:ring-blue-400 hover:ring-offset-2'
                } ${activePanel === key ? 'ring-2 ring-blue-400 ring-offset-2' : ''}`}
              >
                {icon}
              </div>
              <div
                className={`text-[12px] font-semibold tracking-wide transition-all duration-200 ${
                  collapsed
                    ? 'mt-2 text-white/90'
                    : 'mt-1 text-gray-200 group-hover:text-blue-300'
                }`}
              >
                {label}
              </div>
            </div>
          ))}
        </div>
      </aside>
      {panelContent && (
        <div
          className={`pointer-events-auto relative h-full overflow-hidden bg-white/80 backdrop-blur transition-all duration-300 ${
            collapsed
              ? 'pointer-events-none w-0 opacity-0'
              : 'pointer-events-auto w-80 opacity-100 rounded-r-3xl border border-slate-200/60 border-l border-slate-200/40'
          }`}
          aria-hidden={collapsed}
        >
          {!collapsed && (
            <div className="h-full overflow-hidden">
              {panelContent}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
