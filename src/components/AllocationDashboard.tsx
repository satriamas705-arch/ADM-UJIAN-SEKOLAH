import React, { useMemo } from 'react';
import {
  Users,
  Building2,
  Armchair,
  CheckCircle2,
  AlertTriangle,
  Play,
  RotateCcw,
  Sparkles,
  FileText,
  FileSpreadsheet,
  DoorOpen,
  ArrowRight,
  ShieldCheck,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Layers,
  ListOrdered,
  Shuffle,
  GraduationCap,
  Check,
  SlidersHorizontal,
  Hash,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Student,
  Room,
  ExamSettings,
  SortMethod,
  AllocationSummary,
  ParticipantNumberFormatPreset,
} from '../types';
import { AppTab } from './Header';
import {
  exportAttendancePdfForRoom,
  exportDoorPosterPdf,
  exportRoomParticipantsPdf,
} from '../utils/exportPdf';
import { allocateStudentsToRooms } from '../utils/allocator';
import {
  PARTICIPANT_FORMAT_PRESETS,
  PARTICIPANT_PATTERN_TOKENS,
  formatParticipantNumber,
} from '../utils/participantNumber';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
} from 'recharts';

interface AllocationDashboardProps {
  students: Student[];
  rooms: Room[];
  settings: ExamSettings;
  summary: AllocationSummary;
  onUpdateSettings: (newSettings: ExamSettings) => void;
  onRunAllocation: () => void;
  onResetAllocation: () => void;
  onApplyUniformRoomCapacity?: (capacity: number) => void;
  onSelectRoomForSeating: (roomId: string) => void;
  onNavigateTab: (tab: AppTab) => void;
}

export const AllocationDashboard: React.FC<AllocationDashboardProps> = ({
  students,
  rooms,
  settings,
  summary,
  onUpdateSettings,
  onRunAllocation,
  onResetAllocation,
  onApplyUniformRoomCapacity,
  onSelectRoomForSeating,
  onNavigateTab,
}) => {
  const isAllocated = summary.allocatedStudents > 0;
  const isCapacitySufficient = summary.totalCapacity >= summary.totalStudents;

  // Data for Recharts comparison
  const chartData = summary.roomBreakdowns.map((rb) => ({
    name: rb.room.code,
    fullName: rb.room.name,
    building: rb.room.building,
    kapasitas: rb.room.capacity,
    teralokasi: rb.allocatedCount,
    kosong: Math.max(0, rb.room.capacity - rb.allocatedCount),
    rate: rb.occupancyRate,
  }));

  const avgOccupancy =
    summary.totalCapacity > 0
      ? Math.round((summary.allocatedStudents / summary.totalCapacity) * 100)
      : 0;

  const fullRooms = summary.roomBreakdowns.filter(
    (rb) => rb.allocatedCount >= rb.room.capacity && rb.room.capacity > 0
  ).length;

  // Class statistics from student list
  const classStats = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of students) {
      const cls = s.className?.trim() || 'Tanpa Kelas';
      map[cls] = (map[cls] || 0) + 1;
    }
    return map;
  }, [students]);

  const detectedClasses = useMemo(() => {
    return Object.keys(classStats).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [classStats]);

  // Current active class order
  const currentClassOrder = useMemo(() => {
    if (settings.customClassOrder && settings.customClassOrder.length > 0) {
      const set = new Set(settings.customClassOrder);
      const ordered = settings.customClassOrder.filter((c) => classStats[c]);
      for (const c of detectedClasses) {
        if (!set.has(c)) ordered.push(c);
      }
      return ordered;
    }
    return detectedClasses;
  }, [settings.customClassOrder, detectedClasses, classStats]);

  // Handlers to reorder classes
  const handleMoveClass = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= currentClassOrder.length) return;
    const newOrder = [...currentClassOrder];
    const [moved] = newOrder.splice(index, 1);
    newOrder.splice(targetIndex, 0, moved);
    onUpdateSettings({ ...settings, customClassOrder: newOrder });
  };

  const handleSortClassesAsc = () => {
    const sorted = [...detectedClasses].sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
    );
    onUpdateSettings({ ...settings, customClassOrder: sorted });
  };

  const handleSortClassesDesc = () => {
    const sorted = [...detectedClasses].sort((a, b) =>
      b.localeCompare(a, undefined, { numeric: true, sensitivity: 'base' })
    );
    onUpdateSettings({ ...settings, customClassOrder: sorted });
  };

  const handleResetClassOrder = () => {
    onUpdateSettings({ ...settings, customClassOrder: undefined });
  };

  // Projected allocation preview
  const projectedAllocation = useMemo(() => {
    if (students.length === 0 || rooms.length === 0) return null;
    return allocateStudentsToRooms(students, rooms, settings);
  }, [students, rooms, settings]);

  const CustomChartTooltip = ({
    active,
    payload,
  }: {
    active?: boolean;
    payload?: Array<{ payload: typeof chartData[0] }>;
  }) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-slate-900 text-white p-3 rounded-lg shadow-xl text-xs space-y-1.5 border border-slate-700 min-w-[210px]">
          <div className="flex items-center justify-between border-b border-slate-700 pb-1.5">
            <span className="font-bold text-slate-100">{data.fullName} ({data.name})</span>
            <span className="font-mono text-2xs px-1.5 py-0.5 rounded bg-slate-800 text-emerald-400 font-bold">
              {data.rate}% Terisi
            </span>
          </div>
          <p className="text-2xs text-slate-400">{data.building}</p>
          <div className="space-y-1 pt-1 font-mono text-2xs">
            <div className="flex justify-between items-center text-slate-300">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-400 inline-block" />
                Aturan Kapasitas:
              </span>
              <span className="font-bold text-white">{data.kapasitas} Kursi</span>
            </div>
            <div className="flex justify-between items-center text-emerald-300">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-900 border border-slate-500 inline-block" />
                Siswa Teralokasi:
              </span>
              <span className="font-bold text-emerald-400">{data.teralokasi} Siswa</span>
            </div>
            <div className="flex justify-between items-center text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-200 inline-block" />
                Kursi Kosong:
              </span>
              <span className="font-bold text-slate-300">{data.kosong} Kursi</span>
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-6">
      {/* Page Title & Status Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Pembagian Ruang Ujian Otomatis
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            {settings.examTitle} &middot; Tahun Ajaran {settings.academicYear} &middot; {settings.examSession}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isAllocated ? (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Ruang Telah Dialokasikan</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-md text-xs font-semibold">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Belum Dialokasikan</span>
            </div>
          )}
        </div>
      </div>

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.02 }}
          className="interactive-card bg-white border border-slate-200/90 rounded-xl p-4 shadow-2xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Siswa Terdaftar</span>
            <span className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {summary.totalStudents}
            </span>
            <span className="text-xs text-slate-500">orang</span>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.06 }}
          className="interactive-card bg-white border border-slate-200/90 rounded-xl p-4 shadow-2xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Kapasitas Kursi Total</span>
            <span className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
              <Armchair className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {summary.totalCapacity}
            </span>
            <span className="text-xs text-slate-500">di {summary.totalRooms} ruang</span>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.1 }}
          className="interactive-card bg-white border border-slate-200/90 rounded-xl p-4 shadow-2xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Siswa Teralokasi</span>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-emerald-700">
              {summary.allocatedStudents}
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              ({summary.totalStudents > 0 ? Math.round((summary.allocatedStudents / summary.totalStudents) * 100) : 0}%)
            </span>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.14 }}
          className="interactive-card bg-white border border-slate-200/90 rounded-xl p-4 shadow-2xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Sisa Kursi Kosong</span>
            <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-700">
              {summary.remainingCapacity}
            </span>
            <span className="text-xs text-slate-500">kursi cadangan</span>
          </div>
        </motion.div>
      </div>

      {/* Capacity Warning if not enough room */}
      {!isCapacitySufficient && (
        <div className="bg-rose-50 border border-rose-200 rounded-lg p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-rose-900">
            <p className="font-semibold">Kapasitas Ruang Tidak Mencukupi!</p>
            <p className="mt-0.5">
              Jumlah siswa ({summary.totalStudents}) melebihi total kapasitas seluruh ruangan ({summary.totalCapacity}).
              Sebanyak {summary.totalStudents - summary.totalCapacity} siswa tidak akan kebagian kursi. Silakan tambah ruangan baru atau tingkatkan kapasitas kursi.
            </p>
          </div>
        </div>
      )}

      {/* Control Panel: Konfigurasi Pembagian Ruang Ujian Otomatis */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-5 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Konfigurasi Pembagian Ruang Ujian Otomatis
              </h2>
              <span className="text-2xs font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono">
                5 METODE TERSEDIA
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih metode penempatan siswa ke ruang ujian: Berdasarkan Urutan Kelas, Silang Antar Kelas, atau Pengurutan NIS
            </p>
          </div>

          <div className="flex items-center gap-2">
            {isAllocated && (
              <motion.button
                whileTap={{ scale: 0.97 }}
                onClick={onResetAllocation}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Alokasi
              </motion.button>
            )}

            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              onClick={onRunAllocation}
              className="flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-indigo-600 to-slate-900 hover:from-indigo-500 hover:to-slate-800 rounded-lg shadow-md shadow-indigo-950/15 transition-all"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Jalankan Pembagian Otomatis</span>
            </motion.button>
          </div>
        </div>

        {/* Algorithm Selection Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          {/* Method 1: Class Order */}
          <label
            className={`relative flex flex-col p-3.5 rounded-xl border cursor-pointer transition-all duration-150 ${
              settings.sortMethod === 'class-order'
                ? 'border-indigo-600 bg-indigo-50/40 ring-2 ring-indigo-600/15 shadow-sm'
                : 'border-slate-200 hover:border-slate-300 hover:-translate-y-0.5 bg-white'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <GraduationCap className="w-3.5 h-3.5 text-slate-700" />
                Urutan Kelas
              </span>
              <input
                type="radio"
                name="sortMethod"
                value="class-order"
                checked={settings.sortMethod === 'class-order'}
                onChange={() => onUpdateSettings({ ...settings, sortMethod: 'class-order' })}
                className="text-slate-900 focus:ring-slate-900"
              />
            </div>
            <span className="text-2xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded px-1.5 py-0.5 mt-1.5 inline-block w-fit">
              STANDAR SEKOLAH / ROMBEL
            </span>
            <p className="text-2xs text-slate-600 mt-1.5 leading-relaxed">
              Siswa dialokasikan berurutan menurut urutan kelas (misal Kelas 7A &rarr; 7B &rarr; dst). Mengisi ruang secara rapi per rombel.
            </p>
          </label>

          {/* Method 2: Cross-class */}
          <label
            className={`relative flex flex-col p-3.5 rounded-xl border cursor-pointer transition-all duration-150 ${
              settings.sortMethod === 'nis-cross-class'
                ? 'border-indigo-600 bg-indigo-50/40 ring-2 ring-indigo-600/15 shadow-sm'
                : 'border-slate-200 hover:border-slate-300 hover:-translate-y-0.5 bg-white'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Shuffle className="w-3.5 h-3.5 text-slate-700" />
                Silang Rombel
              </span>
              <input
                type="radio"
                name="sortMethod"
                value="nis-cross-class"
                checked={settings.sortMethod === 'nis-cross-class'}
                onChange={() => onUpdateSettings({ ...settings, sortMethod: 'nis-cross-class' })}
                className="text-indigo-600 focus:ring-indigo-600"
              />
            </div>
            <span className="text-2xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5 mt-1.5 inline-block w-fit">
              ANTI-MENCONTEK RESMI
            </span>
            <p className="text-2xs text-slate-600 mt-1.5 leading-relaxed">
              Menyilang siswa antar rombel secara bergantian di tiap ruang agar teman satu kelas tidak duduk berdampingan.
            </p>
          </label>

          {/* Method 3: Ascending */}
          <label
            className={`relative flex flex-col p-3.5 rounded-xl border cursor-pointer transition-all duration-150 ${
              settings.sortMethod === 'nis-asc'
                ? 'border-indigo-600 bg-indigo-50/40 ring-2 ring-indigo-600/15 shadow-sm'
                : 'border-slate-200 hover:border-slate-300 hover:-translate-y-0.5 bg-white'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <ListOrdered className="w-3.5 h-3.5 text-slate-700" />
                Urut NIS Kecil
              </span>
              <input
                type="radio"
                name="sortMethod"
                value="nis-asc"
                checked={settings.sortMethod === 'nis-asc'}
                onChange={() => onUpdateSettings({ ...settings, sortMethod: 'nis-asc' })}
                className="text-indigo-600 focus:ring-indigo-600"
              />
            </div>
            <span className="text-2xs font-semibold text-slate-600 bg-slate-100 border border-slate-200 rounded px-1.5 py-0.5 mt-1.5 inline-block w-fit">
              ASCENDING (01 &rarr; 99)
            </span>
            <p className="text-2xs text-slate-600 mt-1.5 leading-relaxed">
              Mengalokasikan seluruh siswa murni dari nomor NIS paling kecil berurutan ke Ruang 01, Ruang 02, dan seterusnya.
            </p>
          </label>

          {/* Method 4: Odd-Even */}
          <label
            className={`relative flex flex-col p-3.5 rounded-xl border cursor-pointer transition-all duration-150 ${
              settings.sortMethod === 'nis-odd-even'
                ? 'border-indigo-600 bg-indigo-50/40 ring-2 ring-indigo-600/15 shadow-sm'
                : 'border-slate-200 hover:border-slate-300 hover:-translate-y-0.5 bg-white'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-slate-700" />
                Ganjil - Genap
              </span>
              <input
                type="radio"
                name="sortMethod"
                value="nis-odd-even"
                checked={settings.sortMethod === 'nis-odd-even'}
                onChange={() => onUpdateSettings({ ...settings, sortMethod: 'nis-odd-even' })}
                className="text-indigo-600 focus:ring-indigo-600"
              />
            </div>
            <span className="text-2xs font-semibold text-slate-600 bg-slate-100 border border-slate-200 rounded px-1.5 py-0.5 mt-1.5 inline-block w-fit">
              SELINGAN DIGIT
            </span>
            <p className="text-2xs text-slate-600 mt-1.5 leading-relaxed">
              Membagi siswa berdasarkan digit akhir NIS ganjil dan genap, lalu menyusun nomor kursi secara bergantian.
            </p>
          </label>

          {/* Method 5: Descending */}
          <label
            className={`relative flex flex-col p-3.5 rounded-xl border cursor-pointer transition-all duration-150 ${
              settings.sortMethod === 'nis-desc'
                ? 'border-indigo-600 bg-indigo-50/40 ring-2 ring-indigo-600/15 shadow-sm'
                : 'border-slate-200 hover:border-slate-300 hover:-translate-y-0.5 bg-white'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <ListOrdered className="w-3.5 h-3.5 text-slate-700" />
                Urut NIS Besar
              </span>
              <input
                type="radio"
                name="sortMethod"
                value="nis-desc"
                checked={settings.sortMethod === 'nis-desc'}
                onChange={() => onUpdateSettings({ ...settings, sortMethod: 'nis-desc' })}
                className="text-indigo-600 focus:ring-indigo-600"
              />
            </div>
            <span className="text-2xs font-semibold text-slate-600 bg-slate-100 border border-slate-200 rounded px-1.5 py-0.5 mt-1.5 inline-block w-fit">
              DESCENDING (99 &rarr; 01)
            </span>
            <p className="text-2xs text-slate-600 mt-1.5 leading-relaxed">
              Mengalokasikan siswa mulai dari nomor induk sekolah paling besar (siswa angkatan terbaru) terlebih dahulu.
            </p>
          </label>
        </div>

        {/* Dedicated Panel: Konfigurasi Lanjutan Pembagian Berdasarkan Urutan Kelas */}
        <AnimatePresence initial={false}>
        {settings.sortMethod === 'class-order' && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="bg-slate-50/80 border border-indigo-200/80 rounded-xl p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-indigo-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <GraduationCap className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                    Konfigurasi & Urutan Kelas untuk Pembagian Ruang
                  </h3>
                  <p className="text-2xs text-slate-500">
                    Atur prioritas urutan kelas yang masuk ke Ruang 01, Ruang 02, dst., serta aturan penyusunan siswa di dalam kelas
                  </p>
                </div>
              </div>

              {/* Quick Sort Actions */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSortClassesAsc}
                  className="px-2.5 py-1 text-2xs font-semibold bg-white text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors flex items-center gap-1"
                  title="Urutkan kelas secara alfabetis naik (A ke Z)"
                >
                  <ArrowUp className="w-3 h-3 text-slate-500" />
                  <span>Urut A &rarr; Z</span>
                </button>
                <button
                  type="button"
                  onClick={handleSortClassesDesc}
                  className="px-2.5 py-1 text-2xs font-semibold bg-white text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors flex items-center gap-1"
                  title="Urutkan kelas secara alfabetis turun (Z ke A)"
                >
                  <ArrowDown className="w-3 h-3 text-slate-500" />
                  <span>Urut Z &rarr; A</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetClassOrder}
                  className="px-2.5 py-1 text-2xs font-semibold bg-white text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors"
                  title="Kembalikan urutan bawaan"
                >
                  Reset
                </button>
              </div>
            </div>

            {/* Class Priority Sequence Badges */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-2xs">
                <span className="font-semibold text-slate-700 uppercase tracking-wide">
                  Urutan Prioritas Masuk Ruangan ({currentClassOrder.length} Kelas Terdeteksi):
                </span>
                <span className="text-slate-500">
                  Gunakan tombol panah (&larr; / &rarr;) untuk memindahkan posisi prioritas kelas
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {currentClassOrder.map((clsName, idx) => {
                  const studentCount = classStats[clsName] || 0;
                  const isFirst = idx === 0;
                  const isLast = idx === currentClassOrder.length - 1;

                  return (
                    <motion.div
                      layout
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      key={clsName}
                      className="bg-white border border-slate-300 rounded-lg p-2 flex items-center gap-2 shadow-2xs hover:border-indigo-300 transition-colors"
                    >
                      <span className="w-5 h-5 rounded-full bg-indigo-600 text-white font-mono font-bold text-2xs flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="pr-1">
                        <span className="text-xs font-bold text-slate-900 block leading-tight">
                          {clsName}
                        </span>
                        <span className="text-2xs text-slate-500 font-mono">
                          {studentCount} siswa
                        </span>
                      </div>

                      {/* Reorder buttons */}
                      <div className="flex items-center gap-0.5 border-l border-slate-200 pl-1.5 ml-1">
                        <button
                          type="button"
                          disabled={isFirst}
                          onClick={() => handleMoveClass(idx, 'up')}
                          className={`p-1 rounded transition-colors ${
                            isFirst
                              ? 'text-slate-300 cursor-not-allowed'
                              : 'text-slate-600 hover:bg-indigo-50 hover:text-indigo-700'
                          }`}
                          title="Pindahkan lebih awal"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isLast}
                          onClick={() => handleMoveClass(idx, 'down')}
                          className={`p-1 rounded transition-colors ${
                            isLast
                              ? 'text-slate-300 cursor-not-allowed'
                              : 'text-slate-600 hover:bg-indigo-50 hover:text-indigo-700'
                          }`}
                          title="Pindahkan lebih akhir"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            {/* Sub-parameters: Sort inside class & Fill Policy */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              {/* Option A: Urutan Siswa Dalam Kelas */}
              <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                <label className="block text-xs font-bold text-slate-800">
                  Urutan Siswa di Dalam Tiap Kelas
                </label>
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 cursor-pointer text-xs">
                    <input
                      type="radio"
                      name="classSortInside"
                      checked={settings.classSortInside === 'attendance-asc'}
                      onChange={() =>
                        onUpdateSettings({ ...settings, classSortInside: 'attendance-asc' })
                      }
                      className="text-slate-900 focus:ring-slate-900"
                    />
                    <div>
                      <span className="font-semibold text-slate-800">Nomor Absen di Kelas (01 &rarr; N)</span>
                      <span className="text-2xs text-slate-500 block">
                        Sesuai nomor urut absensi di kelas masing-masing.
                      </span>
                    </div>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer text-xs pt-1 border-t border-slate-100">
                    <input
                      type="radio"
                      name="classSortInside"
                      checked={(settings.classSortInside || 'nis-asc') === 'nis-asc'}
                      onChange={() =>
                        onUpdateSettings({ ...settings, classSortInside: 'nis-asc' })
                      }
                      className="text-slate-900 focus:ring-slate-900"
                    />
                    <div>
                      <span className="font-semibold text-slate-800">Nomor Induk Siswa (NIS Naik)</span>
                      <span className="text-2xs text-slate-500 block">
                        Standar rapor & data pokok: siswa diurutkan berdasarkan nomor induk terkecil ke terbesar.
                      </span>
                    </div>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer text-xs pt-1 border-t border-slate-100">
                    <input
                      type="radio"
                      name="classSortInside"
                      checked={settings.classSortInside === 'name-asc'}
                      onChange={() =>
                        onUpdateSettings({ ...settings, classSortInside: 'name-asc' })
                      }
                      className="text-slate-900 focus:ring-slate-900"
                    />
                    <div>
                      <span className="font-semibold text-slate-800">Nama Lengkap Siswa (A &rarr; Z)</span>
                      <span className="text-2xs text-slate-500 block">
                        Diurutkan berdasarkan abjad nama lengkap siswa.
                      </span>
                    </div>
                  </label>
                </div>
              </div>

              {/* Option B: Kebijakan Pengisian Kursi Ruangan */}
              <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                <label className="block text-xs font-bold text-slate-800">
                  Kebijakan Pengisian Kursi Ruang Ujian
                </label>
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 cursor-pointer text-xs">
                    <input
                      type="radio"
                      name="classFillPolicy"
                      checked={(settings.classFillPolicy || 'continuous') === 'continuous'}
                      onChange={() =>
                        onUpdateSettings({ ...settings, classFillPolicy: 'continuous' })
                      }
                      className="text-slate-900 focus:ring-slate-900"
                    />
                    <div>
                      <span className="font-semibold text-slate-800">
                        Berkelanjutan / Isi Penuh (Continuous)
                      </span>
                      <span className="text-2xs text-slate-500 block">
                        Ruang diisi hingga kapasitas maksimum ({settings.defaultRoomCapacity || 24} kursi), lalu sisa siswa masuk ke ruang berikutnya bersama kelas berikutnya (hemat ruang & pengawas).
                      </span>
                    </div>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer text-xs pt-1 border-t border-slate-100">
                    <input
                      type="radio"
                      name="classFillPolicy"
                      checked={settings.classFillPolicy === 'separate-room'}
                      onChange={() =>
                        onUpdateSettings({ ...settings, classFillPolicy: 'separate-room' })
                      }
                      className="text-slate-900 focus:ring-slate-900"
                    />
                    <div>
                      <span className="font-semibold text-slate-800">
                        Pisah Ruang per Kelas (Separate Room)
                      </span>
                      <span className="text-2xs text-slate-500 block">
                        Tiap kelas diupayakan menempati ruang tersendiri tanpa bercampur kelas lain (jika jumlah ruang mencukupi).
                      </span>
                    </div>
                  </label>
                </div>
              </div>
            </div>

            {/* Live Projected Room Breakdown */}
            {projectedAllocation && (
              <div className="pt-2 border-t border-indigo-100">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-2xs font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                    Simulasi & Proyeksi Penempatan Kelas ke Ruang Ujian:
                  </span>
                  <span className="text-2xs font-mono text-slate-500">
                    Total {projectedAllocation.summary.allocatedStudents} siswa &rarr; {projectedAllocation.summary.totalRooms} ruangan
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {projectedAllocation.summary.roomBreakdowns.map((rb) => {
                    const isFull = rb.allocatedCount >= rb.room.capacity;
                    return (
                      <div
                        key={rb.room.id}
                        className="bg-white border border-slate-200 rounded-lg p-3 space-y-2 shadow-2xs"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-2xs font-bold px-1.5 py-0.5 bg-slate-100 rounded text-slate-800">
                              {rb.room.code}
                            </span>
                            <span className="text-xs font-bold text-slate-900">{rb.room.name}</span>
                          </div>
                          <span className={`text-2xs font-mono font-bold px-1.5 py-0.5 rounded ${
                            isFull ? 'bg-slate-900 text-white' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          }`}>
                            {rb.allocatedCount}/{rb.room.capacity}
                          </span>
                        </div>

                        {/* Class composition tags */}
                        <div className="space-y-1">
                          {rb.classCounts && rb.classCounts.length > 0 ? (
                            rb.classCounts.map((cc) => (
                              <div
                                key={cc.className}
                                className="flex items-center justify-between text-2xs py-0.5 px-1.5 rounded bg-slate-50 border border-slate-200/80"
                              >
                                <span className="font-semibold text-slate-800">{cc.className}</span>
                                <span className="font-mono font-bold text-indigo-700">
                                  {cc.count} siswa
                                </span>
                              </div>
                            ))
                          ) : (
                            <span className="text-2xs text-slate-400 italic">Ruang kosong</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </motion.div>
        )}
        </AnimatePresence>

        {/* Global Room Allocation & Seating Configuration */}
        <div className="pt-4 border-t border-slate-200 space-y-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
            <h3 className="text-xs sm:text-sm font-bold text-slate-900">
              Konfigurasi Penempatan Ruang &amp; Kursi
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
            {/* Strategi Distribusi Ruangan */}
            <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-3.5 space-y-2">
              <span className="block font-bold text-slate-800">
                Strategi Distribusi Ruangan
              </span>
              <div className="space-y-1.5">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="dashboardRoomDist"
                    checked={(settings.roomDistributionMode || 'fill-first') === 'fill-first'}
                    onChange={() =>
                      onUpdateSettings({ ...settings, roomDistributionMode: 'fill-first' })
                    }
                    className="mt-0.5 text-indigo-600 focus:ring-indigo-600"
                  />
                  <div>
                    <span className="font-semibold text-slate-900 block">Isi Penuh Berurutan</span>
                    <span className="text-2xs text-slate-500">
                      Ruang 01 diisi penuh sesuai kapasitas sebelum lanjut ke ruang berikutnya.
                    </span>
                  </div>
                </label>
                <label className="flex items-start gap-2 cursor-pointer pt-1.5 border-t border-slate-200/70">
                  <input
                    type="radio"
                    name="dashboardRoomDist"
                    checked={settings.roomDistributionMode === 'even-distribution'}
                    onChange={() =>
                      onUpdateSettings({ ...settings, roomDistributionMode: 'even-distribution' })
                    }
                    className="mt-0.5 text-indigo-600 focus:ring-indigo-600"
                  />
                  <div>
                    <span className="font-semibold text-slate-900 block">Bagi Rata Seimbang</span>
                    <span className="text-2xs text-slate-500">
                      Peserta dibagi merata ke seluruh {rooms.length} ruang aktif (~
                      {Math.round(students.length / Math.max(1, rooms.length))} siswa/ruang).
                    </span>
                  </div>
                </label>
              </div>
            </div>

            {/* Pola Penomoran Kursi */}
            <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-3.5 space-y-2">
              <span className="block font-bold text-slate-800">
                Pola Penomoran Meja dalam Ruang
              </span>
              <div className="space-y-1.5">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="dashboardSeatOrder"
                    checked={(settings.seatOrderMode || 'normal') === 'normal'}
                    onChange={() =>
                      onUpdateSettings({ ...settings, seatOrderMode: 'normal' })
                    }
                    className="mt-0.5 text-indigo-600 focus:ring-indigo-600"
                  />
                  <div>
                    <span className="font-semibold text-slate-900 block">Normal (Kiri &rarr; Kanan)</span>
                    <span className="text-2xs text-slate-500">
                      Nomor meja berurutan dari kiri ke kanan di setiap baris.
                    </span>
                  </div>
                </label>
                <label className="flex items-start gap-2 cursor-pointer pt-1.5 border-t border-slate-200/70">
                  <input
                    type="radio"
                    name="dashboardSeatOrder"
                    checked={settings.seatOrderMode === 'zigzag'}
                    onChange={() =>
                      onUpdateSettings({ ...settings, seatOrderMode: 'zigzag' })
                    }
                    className="mt-0.5 text-indigo-600 focus:ring-indigo-600"
                  />
                  <div>
                    <span className="font-semibold text-slate-900 block">Zig-Zag (Ular per Baris)</span>
                    <span className="text-2xs text-slate-500">
                      Baris ganjil kiri &rarr; kanan, baris genap kanan &rarr; kiri.
                    </span>
                  </div>
                </label>
              </div>
            </div>

            {/* Pengelompokan & Kapasitas Cepat */}
            <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
              <span className="block font-bold text-slate-800">
                Aturan Tambahan &amp; Kapasitas
              </span>

              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(settings.sortGenderWithinRoom)}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, sortGenderWithinRoom: e.target.checked })
                  }
                  className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
                />
                <span className="text-slate-700 leading-snug">
                  Kelompokkan gender dalam ruang (<strong>Putra (L)</strong> lalu <strong>Putri (P)</strong>)
                </span>
              </label>

              <div className="pt-2 border-t border-slate-200/70 space-y-1.5">
                <label className="block text-2xs font-semibold text-slate-600">
                  Kapasitas Standar per Ruang (Kursi):
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={settings.defaultRoomCapacity || 24}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        defaultRoomCapacity: Math.max(1, parseInt(e.target.value, 10) || 24),
                      })
                    }
                    className="w-16 px-2 py-1 font-mono font-bold text-xs bg-white border border-slate-300 rounded-md focus:border-indigo-600 focus:outline-none"
                  />
                  {onApplyUniformRoomCapacity && (
                    <button
                      type="button"
                      onClick={() => onApplyUniformRoomCapacity(settings.defaultRoomCapacity || 24)}
                      className="flex-1 px-2.5 py-1 text-2xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-md transition-colors whitespace-nowrap"
                    >
                      Samakan Semua Ruang
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Format Nomor Ujian / Peserta (Pilihan Preset & Format Manual) */}
          <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Hash className="w-4 h-4 text-indigo-600" />
                <div>
                  <span className="font-bold text-slate-900 block">
                    Format Nomor Ujian / Peserta
                  </span>
                  <span className="text-2xs text-slate-500">
                    Pilih template standar atau susun pola format nomor ujian secara manual
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 bg-white border border-indigo-200 rounded-lg px-3 py-1.5 shadow-2xs">
                <span className="text-2xs font-semibold text-slate-500">Pratinjau:</span>
                <span className="font-mono font-bold text-indigo-700 text-xs">
                  {formatParticipantNumber({
                    student: students[0] || {
                      nis: '240101',
                      className: 'X MIPA 1',
                      attendanceNo: 1,
                    },
                    roomCode: rooms[0]?.code || 'R01',
                    seatNumber: 1,
                    globalIndex: 1,
                    settings: { ...settings, preserveManualParticipantNo: false },
                  })}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="lg:col-span-2">
                <label className="block text-2xs font-bold text-slate-700 mb-1">
                  Pilihan Format Nomor Ujian
                </label>
                <select
                  value={settings.participantFormatPreset || 'prefix-room-seat'}
                  onChange={(e) => {
                    const presetId = e.target.value as ParticipantNumberFormatPreset;
                    const found = PARTICIPANT_FORMAT_PRESETS.find((p) => p.id === presetId);
                    onUpdateSettings({
                      ...settings,
                      participantFormatPreset: presetId,
                      participantCustomPattern:
                        presetId === 'custom'
                          ? settings.participantCustomPattern || '{PREFIX}-{RUANG}-{KURSI}'
                          : found?.pattern || settings.participantCustomPattern,
                    });
                  }}
                  className="w-full px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md focus:border-indigo-600 focus:outline-none"
                >
                  {PARTICIPANT_FORMAT_PRESETS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} ({opt.pattern})
                    </option>
                  ))}
                </select>
                <p className="text-2xs text-slate-500 mt-1">
                  {PARTICIPANT_FORMAT_PRESETS.find(
                    (p) => p.id === (settings.participantFormatPreset || 'prefix-room-seat')
                  )?.description}
                </p>
              </div>

              <div>
                <label className="block text-2xs font-bold text-slate-700 mb-1">
                  Kode Awalan (Prefix)
                </label>
                <input
                  type="text"
                  value={settings.participantPrefix}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, participantPrefix: e.target.value.toUpperCase() })
                  }
                  placeholder="UJN"
                  className="w-full px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-md focus:border-indigo-600 focus:outline-none uppercase"
                />
              </div>

              <div>
                <label className="block text-2xs font-bold text-slate-700 mb-1">
                  Digit Angka (Kursi / Absen)
                </label>
                <select
                  value={settings.participantNumberDigits || 2}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      participantNumberDigits: Number(e.target.value) as 2 | 3 | 4,
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:border-indigo-600 focus:outline-none"
                >
                  <option value={2}>2 Digit (01, 02)</option>
                  <option value={3}>3 Digit (001, 002)</option>
                  <option value={4}>4 Digit (0001, 0002)</option>
                </select>
              </div>
            </div>

            {settings.participantFormatPreset === 'custom' && (
              <div className="bg-white border border-indigo-200 rounded-lg p-3 space-y-2.5">
                <div>
                  <label className="block text-2xs font-bold text-indigo-950 mb-1">
                    Pola Format Nomor Ujian Manual
                  </label>
                  <input
                    type="text"
                    value={settings.participantCustomPattern ?? '{PREFIX}-{RUANG}-{KURSI}'}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        participantCustomPattern: e.target.value,
                      })
                    }
                    placeholder="Contoh: {PREFIX}/{TAHUN}/{KELAS}/{ABSEN}"
                    className="w-full px-3 py-1.5 font-mono text-xs border border-slate-300 rounded-md focus:border-indigo-600 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <span className="text-2xs font-semibold text-slate-500 block">
                    Klik token untuk menyisipkan ke pola manual:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {PARTICIPANT_PATTERN_TOKENS.map((t) => (
                      <button
                        key={t.token}
                        type="button"
                        onClick={() => {
                          const current = settings.participantCustomPattern || '';
                          const sep = current && !current.endsWith('-') && !current.endsWith('/') && !current.endsWith('.') ? '-' : '';
                          onUpdateSettings({
                            ...settings,
                            participantCustomPattern: `${current}${sep}${t.token}`,
                          });
                        }}
                        className="px-2 py-1 text-2xs font-mono bg-slate-100 hover:bg-indigo-50 text-slate-800 hover:text-indigo-800 border border-slate-200 hover:border-indigo-300 rounded transition-colors"
                        title={`Sisipkan ${t.label} (Contoh: ${t.sample})`}
                      >
                        + {t.token} <span className="text-slate-400 font-sans">({t.label})</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/80">
              <label className="flex items-center gap-2 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={settings.preserveManualParticipantNo !== false}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      preserveManualParticipantNo: e.target.checked,
                    })
                  }
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
                />
                <span className="font-medium text-slate-700">
                  Pertahankan <strong>No. Ujian Manual</strong> per siswa saat menjalankan pembagian otomatis
                </span>
              </label>

              <div className="flex items-center gap-1.5 text-slate-500">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>
                  {settings.sortMethod === 'class-order'
                    ? 'Pembagian ruang mengikuti urutan kelas yang Anda tetapkan.'
                    : 'Penomoran kursi dijamin unik tanpa nomor ganda.'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Visual Recharts Bar Chart: Perbandingan Kapasitas vs Siswa Teralokasi */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-4 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Visualisasi Kapasitas vs Siswa Teralokasi Tiap Ruangan
              </h2>
              <span className="text-2xs font-mono font-bold px-2 py-0.5 bg-slate-100 border border-slate-200 rounded text-slate-700">
                Recharts Bar Chart
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Grafik batang interaktif membandingkan aturan kapasitas meja vs jumlah peserta ujian yang menempati ruang
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <div className="px-2.5 py-1 bg-indigo-50/70 border border-indigo-200/80 rounded-lg font-mono">
              <span className="text-indigo-700 text-2xs block">KETERISIAN TOTAL</span>
              <strong className="text-indigo-950">{avgOccupancy}%</strong>
            </div>
            <div className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg font-mono">
              <span className="text-slate-500 text-2xs block">RUANG PENUH</span>
              <strong className="text-slate-900">{fullRooms} / {rooms.length} Ruang</strong>
            </div>
          </div>
        </div>

        {/* Recharts Container */}
        <div className="w-full pt-2">
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 15, right: 20, left: -10, bottom: 5 }}
                barGap={8}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12, fill: '#334155', fontWeight: 600 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip content={<CustomChartTooltip />} />
                <Legend
                  verticalAlign="top"
                  align="right"
                  height={34}
                  iconType="circle"
                  wrapperStyle={{ fontSize: '12px' }}
                />
                <Bar
                  dataKey="kapasitas"
                  name="Kapasitas Kursi (Aturan)"
                  fill="#94a3b8"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={40}
                  animationDuration={550}
                />
                <Bar
                  dataKey="teralokasi"
                  name="Siswa Teralokasi (Terisi)"
                  fill="#4f46e5"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={40}
                  animationDuration={650}
                />
                <Bar
                  dataKey="kosong"
                  name="Sisa Kursi Kosong"
                  fill="#cbd5e1"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={40}
                  animationDuration={750}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart Bottom Info Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-xs">
          <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-md border border-slate-200">
            <span className="text-slate-600">Total Kursi Sesuai Aturan:</span>
            <span className="font-mono font-bold text-slate-900">{summary.totalCapacity} Kursi</span>
          </div>
          <div className="flex items-center justify-between p-2.5 bg-emerald-50/70 rounded-md border border-emerald-200">
            <span className="text-emerald-800">Siswa Telah Dialokasikan:</span>
            <span className="font-mono font-bold text-emerald-900">{summary.allocatedStudents} Siswa</span>
          </div>
          <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-md border border-slate-200">
            <span className="text-slate-600">Kursi Cadangan Tersedia:</span>
            <span className="font-mono font-bold text-slate-900">{summary.remainingCapacity} Kursi</span>
          </div>
        </div>
      </div>

      {/* Room Breakdown Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Rekapitulasi Ruang Ujian</h2>
            <p className="text-xs text-slate-500">
              Status keterisian meja dan alokasi siswa per ruangan
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => onNavigateTab('circulation')}
              className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 flex items-center gap-1"
            >
              <span>Lihat Sirkulasi Ruang & Kelas</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <span className="text-slate-300">|</span>
            <button
              onClick={() => onNavigateTab('rooms')}
              className="text-xs font-semibold text-slate-700 hover:text-slate-900 flex items-center gap-1"
            >
              <span>Kelola Daftar Ruangan</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {summary.roomBreakdowns.map((rb) => {
            const isFull = rb.allocatedCount >= rb.room.capacity;
            return (
              <div
                key={rb.room.id}
                className="interactive-card bg-white border border-slate-200/90 rounded-xl p-4 flex flex-col justify-between hover:border-indigo-200/80 shadow-2xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 bg-indigo-50 border border-indigo-200/80 rounded-md text-indigo-800">
                          {rb.room.code}
                        </span>
                        <h3 className="text-base font-bold text-slate-900">{rb.room.name}</h3>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{rb.room.building}</p>
                    </div>

                    <div className="text-right">
                      <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                        {rb.allocatedCount} / {rb.room.capacity}
                      </span>
                      <span className="text-xs text-slate-500 block">Kursi Terisi</span>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="mt-3 w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, rb.occupancyRate)}%` }}
                      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                      className={`h-full rounded-full ${
                        isFull
                          ? 'bg-gradient-to-r from-indigo-600 to-blue-600'
                          : rb.allocatedCount > 0
                          ? 'bg-emerald-500'
                          : 'bg-slate-300'
                      }`}
                    />
                  </div>

                  {/* Details */}
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs py-2 border-y border-slate-100">
                    <div>
                      <span className="text-slate-500 block">Rentang NIS:</span>
                      <span className="font-mono font-medium text-slate-800">
                        {rb.nisMin && rb.nisMax ? `${rb.nisMin} - ${rb.nisMax}` : '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Pengawas:</span>
                      <span className="text-slate-800 truncate block" title={rb.room.invigilator1}>
                        {rb.room.invigilator1}
                      </span>
                      {rb.room.invigilator1Nip && (
                        <span className="text-2xs font-mono text-slate-500 truncate block">
                          NIP. {rb.room.invigilator1Nip}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Class composition tags */}
                  {rb.classCounts && rb.classCounts.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <span className="text-2xs font-semibold text-slate-500 uppercase tracking-wide">
                        Komposisi Rombel:
                      </span>
                      {rb.classCounts.map((cc) => (
                        <span
                          key={cc.className}
                          className="inline-flex items-center gap-1 text-2xs font-medium px-2 py-0.5 rounded bg-indigo-50/70 border border-indigo-200 text-indigo-900"
                        >
                          <span className="font-bold">{cc.className}</span>
                          <span className="text-indigo-600 font-mono">({cc.count} siswa)</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="mt-3 pt-2 flex items-center justify-between gap-2 text-xs">
                  <button
                    onClick={() => onSelectRoomForSeating(rb.room.id)}
                    className="font-semibold text-slate-900 hover:text-slate-700 flex items-center gap-1"
                  >
                    <span>Denah Kursi</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>

                  <div className="flex flex-wrap items-center justify-end gap-1">
                    <button
                      onClick={() => exportRoomParticipantsPdf(rb.room, students, settings)}
                      className="px-2 py-1 text-slate-700 hover:bg-slate-100 border border-slate-200 rounded flex items-center gap-1"
                      title="Unduh Data Peserta Ruang (PDF)"
                    >
                      <Users className="w-3 h-3 text-slate-500" />
                      <span>Data Peserta</span>
                    </button>
                    <button
                      onClick={() => exportDoorPosterPdf(rb.room, students, settings)}
                      className="px-2 py-1 text-slate-700 hover:bg-slate-100 border border-slate-200 rounded flex items-center gap-1"
                      title="Unduh Tempelan Pintu Ruang (PDF)"
                    >
                      <DoorOpen className="w-3 h-3 text-slate-500" />
                      <span>Tempelan Pintu</span>
                    </button>
                    <button
                      onClick={() => exportAttendancePdfForRoom(rb.room, students, settings)}
                      className="px-2 py-1 text-slate-700 hover:bg-slate-100 border border-slate-200 rounded flex items-center gap-1"
                      title="Unduh Daftar Hadir (PDF)"
                    >
                      <FileText className="w-3 h-3 text-slate-500" />
                      <span>Daftar Hadir</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
