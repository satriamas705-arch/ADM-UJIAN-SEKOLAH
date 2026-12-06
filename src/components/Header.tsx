import React, { useState } from 'react';
import {
  Search,
  Settings,
  FileSpreadsheet,
  Building2,
  Users,
  UserCog,
  LayoutGrid,
  Sliders,
  Eye,
  Calendar,
  Repeat,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ExamSettings } from '../types';

export type AppTab =
  | 'dashboard'
  | 'circulation'
  | 'seating'
  | 'students'
  | 'manage-students'
  | 'rooms'
  | 'schedule'
  | 'rules'
  | 'export'
  | 'settings';

interface HeaderProps {
  settings: ExamSettings;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  onOpenSearch: () => void;
  isAllocated: boolean;
}

interface NavItem {
  id: AppTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Alokasi', icon: Sliders },
  { id: 'circulation', label: 'Sirkulasi', icon: Repeat },
  { id: 'seating', label: 'Denah Ruang', icon: LayoutGrid },
  { id: 'students', label: 'Daftar Peserta', icon: Users },
  { id: 'manage-students', label: 'Data Siswa', icon: UserCog },
  { id: 'rooms', label: 'Ruangan', icon: Building2 },
  { id: 'schedule', label: 'Jadwal Ujian', icon: Calendar },
  { id: 'rules', label: 'Menu Aturan & Kop', icon: Eye },
  { id: 'export', label: 'Ekspor & Cetak', icon: FileSpreadsheet },
  { id: 'settings', label: 'Pengaturan', icon: Settings },
];

export const Header: React.FC<HeaderProps> = ({
  settings,
  activeTab,
  setActiveTab,
  onOpenSearch,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const handleSelectTab = (tab: AppTab) => {
    setActiveTab(tab);
    setIsMobileOpen(false);
  };

  const subtitle = `${settings.activityName || settings.examTitle} · TA ${settings.academicYear}`;

  return (
    <>
      {/* Mobile / Tablet Top Bar */}
      <header className="lg:hidden print:hidden sticky top-0 z-30 bg-slate-900/95 backdrop-blur-md text-white border-b border-slate-800 shadow-sm">
        <div className="px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileOpen(true)}
              className="p-1.5 -ml-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-blue-600 text-white flex items-center justify-center font-bold text-xs shadow-md shadow-indigo-950/50 shrink-0">
              EX
            </div>
            <div className="min-w-0">
              <span className="text-sm font-bold text-white tracking-tight block leading-tight truncate">
                SISPRAK RUANG UJIAN
              </span>
              <span className="text-[11px] text-slate-400 block leading-tight truncate">
                {subtitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenSearch}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-100 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
              title="Cari lokasi ruang & kursi berdasarkan NIS"
            >
              <Search className="w-3.5 h-3.5 text-indigo-400" />
              <span className="hidden sm:inline">Cek NIS</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`p-1.5 border rounded-lg transition-colors ${
                activeTab === 'settings'
                  ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800 border-slate-700'
              }`}
              title="Pengaturan Data Ujian & Sekolah"
              aria-label="Pengaturan"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      <AnimatePresence>
        {isMobileOpen && (
          <div className="lg:hidden print:hidden fixed inset-0 z-50 flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              onClick={() => setIsMobileOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="relative z-10 w-72 max-w-[85vw] bg-slate-900 text-slate-100 border-r border-slate-800 h-full flex flex-col shadow-2xl"
            >
              <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-indigo-500 to-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-md shadow-indigo-950/50 shrink-0">
                    EX
                  </div>
                  <div className="min-w-0">
                    <span className="text-sm font-bold text-white tracking-tight block leading-tight truncate">
                      SISPRAK RUANG UJIAN
                    </span>
                    <span className="text-[11px] text-slate-400 block leading-tight truncate">
                      {subtitle}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMobileOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
                  aria-label="Tutup menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <nav className="flex-1 overflow-y-auto scrollbar-subtle p-3 space-y-1">
                <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Menu Navigasi
                </div>
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectTab(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold rounded-lg transition-all text-left ${
                        isActive
                          ? 'bg-indigo-600 text-white shadow-md shadow-indigo-950/40'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="p-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileOpen(false);
                    onOpenSearch();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2.5 text-xs font-semibold text-slate-100 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors"
                >
                  <Search className="w-4 h-4 text-indigo-400 shrink-0" />
                  <span>Cek NIS Siswa</span>
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Desktop Left Sidebar */}
      <aside
        className={`hidden lg:flex print:hidden sticky top-0 h-screen shrink-0 bg-slate-900 text-slate-100 border-r border-slate-800/90 flex-col transition-all duration-200 z-30 shadow-xl shadow-slate-950/10 ${
          isCollapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        {/* Brand Header */}
        <div
          className={`px-3.5 py-4 border-b border-slate-800/90 flex items-center gap-2.5 ${
            isCollapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          {!isCollapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-md shadow-indigo-950/50 shrink-0 ring-1 ring-white/15">
                EX
              </div>
              <div className="min-w-0">
                <span className="text-sm font-bold text-white tracking-tight block leading-tight truncate">
                  SISPRAK RUANG UJIAN
                </span>
                <span
                  className="text-[11px] text-slate-400 block leading-tight truncate mt-0.5"
                  title={subtitle}
                >
                  {subtitle}
                </span>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors shrink-0"
            title={isCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            aria-label={isCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
          >
            {isCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto scrollbar-subtle px-2.5 py-3.5 space-y-1">
          {!isCollapsed && (
            <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Menu Utama
            </div>
          )}

          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                title={isCollapsed ? item.label : undefined}
                className={`group relative w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors ${
                  isCollapsed ? 'justify-center px-0' : 'text-left'
                } ${
                  isActive
                    ? 'text-white'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 shadow-md shadow-indigo-950/50 ring-1 ring-white/15"
                  />
                )}
                <Icon
                  className={`relative z-10 w-4 h-4 shrink-0 transition-transform duration-150 group-hover:scale-110 ${
                    isActive ? 'text-white' : 'text-slate-400 group-hover:text-indigo-300'
                  }`}
                />
                {!isCollapsed && (
                  <span className="relative z-10 truncate">{item.label}</span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Quick Actions Footer */}
        <div className="p-2.5 border-t border-slate-800/90">
          <button
            type="button"
            onClick={onOpenSearch}
            className={`w-full flex items-center gap-2 px-3 py-2.5 text-xs font-semibold text-slate-100 bg-slate-800/90 hover:bg-slate-800 border border-slate-700/80 hover:border-indigo-500/60 rounded-lg transition-all ${
              isCollapsed ? 'justify-center px-0' : ''
            }`}
            title="Cari lokasi ruang & kursi berdasarkan NIS"
          >
            <Search className="w-4 h-4 text-indigo-400 shrink-0" />
            {!isCollapsed && <span className="truncate">Cek NIS Siswa</span>}
          </button>
        </div>
      </aside>
    </>
  );
};
