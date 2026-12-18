import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Header, AppTab } from './components/Header';
import { AllocationDashboard } from './components/AllocationDashboard';
import { RoomSeatingMap } from './components/RoomSeatingMap';
import { StudentListTable } from './components/StudentListTable';
import { StudentManagement } from './components/StudentManagement';
import { RoomManagement } from './components/RoomManagement';
import { ScheduleManagement } from './components/ScheduleManagement';
import { RulesAndPreviewMenu, PreviewDocType } from './components/RulesAndPreviewMenu';
import { ExportCenter } from './components/ExportCenter';
import { ParticipantCirculation } from './components/ParticipantCirculation';
import { StudentSearchModal } from './components/StudentSearchModal';
import { StudentDrivePhotoModal } from './components/StudentDrivePhotoModal';
import { SettingsPage } from './components/SettingsPage';
import { Student, Room, ExamSettings, ExamScheduleItem } from './types';
import { defaultExamSettings, defaultRooms, sampleStudents, defaultExamSchedule } from './utils/sampleData';
import { allocateStudentsToRooms } from './utils/allocator';
import { applyCirculationDayToStudents, CirculationPattern } from './utils/circulation';
import { syncStoredDocumentsWithSettings } from './utils/examDocuments';
import { ExamBackupData, persistDocumentExtrasFromBackup } from './utils/backupRestore';
import {
  buildLocalDbPayload,
  fetchLocalDbState,
  saveLocalDbState,
} from './utils/localDbClient';
import { ensureTransparentStampDataUrl } from './utils/imageTransparency';
import { Check } from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';

export default function App() {
  // Load state from localStorage or initial defaults
  const [settings, setSettings] = useState<ExamSettings>(() => {
    try {
      const saved = localStorage.getItem('autoexam_settings');
      return saved ? JSON.parse(saved) : defaultExamSettings;
    } catch {
      return defaultExamSettings;
    }
  });

  const [rooms, setRooms] = useState<Room[]>(() => {
    try {
      const saved = localStorage.getItem('autoexam_rooms');
      return saved ? JSON.parse(saved) : defaultRooms;
    } catch {
      return defaultRooms;
    }
  });

  const [students, setStudents] = useState<Student[]>(() => {
    try {
      const saved = localStorage.getItem('autoexam_students');
      if (saved) {
        return JSON.parse(saved);
      }
      // On first load, pre-allocate sample students so user immediately has full interactive experience
      const { allocatedStudents } = allocateStudentsToRooms(
        sampleStudents,
        defaultRooms,
        defaultExamSettings
      );
      return allocatedStudents;
    } catch {
      return sampleStudents;
    }
  });

  const [schedules, setSchedules] = useState<ExamScheduleItem[]>(() => {
    try {
      const saved = localStorage.getItem('autoexam_schedules');
      return saved ? JSON.parse(saved) : defaultExamSchedule;
    } catch {
      return defaultExamSchedule;
    }
  });

  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');

  const [selectedRoomId, setSelectedRoomId] = useState<string>(defaultRooms[0]?.id || '');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isDrivePhotoModalOpen, setIsDrivePhotoModalOpen] = useState(false);
  const [activeSearchStudent, setActiveSearchStudent] = useState<Student | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [restoreRevision, setRestoreRevision] = useState<number>(0);
  const [docsVersion, setDocsVersion] = useState<number>(0);
  const [isLocalDbHydrated, setIsLocalDbHydrated] = useState<boolean>(false);
  const skipNextAutoSaveRef = useRef<boolean>(false);
  const [previewLaunchConfig, setPreviewLaunchConfig] = useState<{
    docType: PreviewDocType;
    roomId?: string;
    nonce: number;
  } | null>(null);

  const handleOpenPrintPreview = (docType: PreviewDocType, roomId?: string) => {
    setPreviewLaunchConfig((prev) => ({
      docType,
      roomId,
      nonce: (prev?.nonce || 0) + 1,
    }));
    setActiveTab('rules');
  };

  // Sync state to LocalStorage
  useEffect(() => {
    try {
      localStorage.setItem('autoexam_settings', JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  // Automatically convert any stored/restored opaque-background school stamp into a transparent PNG
  useEffect(() => {
    const currentStamp = settings.schoolStamp;
    if (!currentStamp) return;

    let cancelled = false;
    ensureTransparentStampDataUrl(currentStamp)
      .then((transparentPng) => {
        if (!cancelled && transparentPng && transparentPng !== currentStamp) {
          setSettings((prev) =>
            prev.schoolStamp === currentStamp
              ? { ...prev, schoolStamp: transparentPng }
              : prev
          );
        }
      })
      .catch(() => {
        // Ignore decode errors for custom image payloads
      });

    return () => {
      cancelled = true;
    };
  }, [settings.schoolStamp]);

  useEffect(() => {
    try {
      localStorage.setItem('autoexam_rooms', JSON.stringify(rooms));
    } catch {
      // ignore
    }
  }, [rooms]);

  useEffect(() => {
    try {
      localStorage.setItem('autoexam_students', JSON.stringify(students));
    } catch {
      // ignore
    }
  }, [students]);

  useEffect(() => {
    try {
      localStorage.setItem('autoexam_schedules', JSON.stringify(schedules));
    } catch {
      // ignore
    }
  }, [schedules]);

  // Listen to journal/handover updates from document previews
  useEffect(() => {
    const handleDocsUpdated = () => {
      setDocsVersion((prev) => prev + 1);
    };
    window.addEventListener('autoexam:docs-updated', handleDocsUpdated);
    return () => window.removeEventListener('autoexam:docs-updated', handleDocsUpdated);
  }, []);

  // Hydrate state from local-db folder on initial load (or seed local-db if empty)
  useEffect(() => {
    let cancelled = false;
    fetchLocalDbState().then(async (res) => {
      if (cancelled) return;
      if (!res) {
        setIsLocalDbHydrated(true);
        return;
      }

      if (res.hasData && res.data) {
        skipNextAutoSaveRef.current = true;
        persistDocumentExtrasFromBackup(res.data, true);
        setSettings(res.data.settings);
        setRooms(res.data.rooms);
        setStudents(res.data.students);
        setSchedules(res.data.schedules);
        if (res.data.rooms.length > 0) {
          setSelectedRoomId((prev) =>
            res.data!.rooms.some((r) => r.id === prev) ? prev : res.data!.rooms[0].id
          );
        }
        setRestoreRevision((prev) => prev + 1);
      } else {
        const initialPayload = buildLocalDbPayload(settings, rooms, students, schedules);
        await saveLocalDbState(initialPayload);
        window.dispatchEvent(new CustomEvent('autoexam:local-db-synced'));
      }
      if (!cancelled) {
        setIsLocalDbHydrated(true);
      }
    });

    return () => {
      cancelled = true;
    };
    // Run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced auto-save to local-db folder whenever any data changes
  useEffect(() => {
    if (!isLocalDbHydrated) return;
    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }

    const timer = window.setTimeout(async () => {
      const payload = buildLocalDbPayload(settings, rooms, students, schedules);
      const result = await saveLocalDbState(payload);
      if (result.ok) {
        window.dispatchEvent(new CustomEvent('autoexam:local-db-synced'));
      }
    }, 450);

    return () => window.clearTimeout(timer);
  }, [settings, rooms, students, schedules, docsVersion, isLocalDbHydrated]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleRestoreBackup = (data: ExamBackupData, sourceFormat: 'json' | 'sql') => {
    persistDocumentExtrasFromBackup(data);
    setSettings(data.settings);
    setRooms(data.rooms);
    setStudents(data.students);
    setSchedules(data.schedules);
    setSelectedRoomId(data.rooms[0]?.id || '');
    setRestoreRevision((prev) => prev + 1);
    showToast(
      `Data berhasil dipulihkan dari ${sourceFormat === 'json' ? 'backup JSON / folder lokal' : 'backup SQL'} (${data.students.length} siswa, ${data.rooms.length} ruang, ${data.schedules.length} jadwal).`
    );
  };

  // Compute allocation summary
  const summary = useMemo(() => {
    const totalStudents = students.length;
    const allocated = students.filter((s) => s.roomId);
    const totalCapacity = rooms.reduce((acc, r) => acc + r.capacity, 0);

    const roomBreakdowns = rooms.map((room) => {
      const roomStudents = students.filter((s) => s.roomId === room.id);
      const nisList = roomStudents.map((s) => s.nis).sort();

      const classCountMap: Record<string, number> = {};
      for (const s of roomStudents) {
        const c = s.className?.trim() || 'Tanpa Kelas';
        classCountMap[c] = (classCountMap[c] || 0) + 1;
      }
      const classCounts = Object.entries(classCountMap).map(([className, count]) => ({
        className,
        count,
      }));

      return {
        room,
        allocatedCount: roomStudents.length,
        occupancyRate: Math.round((roomStudents.length / Math.max(1, room.capacity)) * 100),
        nisMin: nisList[0],
        nisMax: nisList[nisList.length - 1],
        classCounts,
      };
    });

    return {
      totalStudents,
      allocatedStudents: allocated.length,
      unallocatedStudents: Math.max(0, totalStudents - allocated.length),
      totalRooms: rooms.length,
      totalCapacity,
      remainingCapacity: Math.max(0, totalCapacity - allocated.length),
      roomBreakdowns,
    };
  }, [students, rooms]);

  // Execute Automatic Allocation
  const handleRunAllocation = () => {
    const { allocatedStudents } = allocateStudentsToRooms(students, rooms, settings);
    setStudents(allocatedStudents);

    let methodLabel = 'Berdasarkan Urutan Kelas (Per Rombel)';
    if (settings.sortMethod === 'class-order') methodLabel = 'Berdasarkan Urutan Kelas (Per Rombel)';
    if (settings.sortMethod === 'nis-cross-class') methodLabel = 'Silang Antar Rombel / Kelas';
    if (settings.sortMethod === 'nis-asc') methodLabel = 'Urut NIS Terkecil (Ascending)';
    if (settings.sortMethod === 'nis-desc') methodLabel = 'Urut NIS Terbesar (Descending)';
    if (settings.sortMethod === 'nis-odd-even') methodLabel = 'Pola NIS Ganjil-Genap';

    showToast(`Berhasil mengalokasikan ${allocatedStudents.filter(s => s.roomId).length} siswa dengan metode "${methodLabel}"!`);
  };

  // Reset Allocation
  const handleResetAllocation = () => {
    const reset = students.map((s) => ({
      ...s,
      roomId: undefined,
      roomName: undefined,
      seatNumber: undefined,
      participantNo: undefined,
    }));
    setStudents(reset);
    showToast('Alokasi ruang dan nomor meja berhasil direset.');
  };

  // Apply Daily Circulation / Rotation
  const handleApplyCirculationDay = (
    pattern: CirculationPattern,
    dayIndex: number,
    dayLabel: string
  ) => {
    const rotated = applyCirculationDayToStudents(
      students,
      rooms,
      pattern,
      dayIndex,
      settings
    );
    setStudents(rotated);
    showToast(`Sirkulasi rotasi untuk ${dayLabel} berhasil diterapkan ke alokasi ruang aktif!`);
  };

  // Apply edited circulation matrix / individual move / custom rotation to all rooms
  const handleUpdateStudentsFromCirculation = (updatedStudents: Student[], message: string) => {
    setStudents(updatedStudents);
    showToast(message);
  };

  // Swap Seats between two students
  const handleSwapStudents = (id1: string, id2: string) => {
    const s1 = students.find((s) => s.id === id1);
    const s2 = students.find((s) => s.id === id2);
    if (!s1 || !s2) return;

    const updated = students.map((s) => {
      if (s.id === id1) {
        return {
          ...s,
          roomId: s2.roomId,
          roomName: s2.roomName,
          seatNumber: s2.seatNumber,
          participantNo: s2.participantNo,
        };
      }
      if (s.id === id2) {
        return {
          ...s,
          roomId: s1.roomId,
          roomName: s1.roomName,
          seatNumber: s1.seatNumber,
          participantNo: s1.participantNo,
        };
      }
      return s;
    });

    setStudents(updated);
    showToast(`Tempat duduk ${s1.name} dan ${s2.name} berhasil ditukar!`);
  };

  // Student CRUD
  const handleAddStudent = (newStudent: Omit<Student, 'id'>) => {
    const created: Student = {
      ...newStudent,
      id: `std-${Date.now()}`,
    };
    setStudents((prev) => [...prev, created]);
    showToast(`Siswa "${newStudent.name}" berhasil ditambahkan.`);
  };

  const handleEditStudent = (updatedStudent: Student) => {
    setStudents((prev) =>
      prev.map((s) => (s.id === updatedStudent.id ? updatedStudent : s))
    );
    showToast(`Data siswa "${updatedStudent.name}" diperbarui.`);
  };

  const handleDeleteStudent = (id: string) => {
    setStudents((prev) => prev.filter((s) => s.id !== id));
    showToast('Siswa berhasil dihapus.');
  };

  const handleImportStudents = (imported: Student[]) => {
    setStudents(imported);
    // Auto-allocate upon import for seamless UX
    const { allocatedStudents } = allocateStudentsToRooms(imported, rooms, settings);
    setStudents(allocatedStudents);
    showToast(`Berhasil mengimpor ${imported.length} siswa dan menjalankan pembagian ruang otomatis!`);
  };

  const handleLoadSampleStudents = () => {
    const { allocatedStudents } = allocateStudentsToRooms(sampleStudents, rooms, settings);
    setStudents(allocatedStudents);
    showToast('Data sampel 80 siswa berhasil dimuat dan dialokasikan ke 4 ruangan!');
  };

  const handleClearAllStudents = () => {
    setStudents([]);
    showToast('Semua data siswa telah dibersihkan.');
  };

  const handleAutoFillAttendance = () => {
    const classCounters: Record<string, number> = {};
    const updated = students.map((s) => {
      const cls = s.className?.trim() || 'Tanpa Kelas';
      classCounters[cls] = (classCounters[cls] || 0) + 1;
      return {
        ...s,
        attendanceNo: classCounters[cls],
      };
    });
    setStudents(updated);
    showToast('Nomor absen di kelas (01..N) berhasil diisi otomatis untuk seluruh siswa.');
  };

  const handleApplyStudentPhotos = (
    updates: { studentId: string; photoUrl: string; fileId: string; fileName: string }[],
    classLabel: string
  ) => {
    const updateMap = new Map(updates.map((u) => [u.studentId, u]));
    setStudents((prev) =>
      prev.map((s) => {
        const hit = updateMap.get(s.id);
        if (!hit) return s;
        return {
          ...s,
          photoUrl: hit.photoUrl,
          photoDriveFileId: hit.fileId,
          photoFileName: hit.fileName,
        };
      })
    );
    showToast(
      `Berhasil menerapkan ${updates.length} pas foto siswa untuk ${classLabel} (tersinkron ke Kartu Ujian).`
    );
  };

  const handleClearClassPhotos = (className: string) => {
    setStudents((prev) =>
      prev.map((s) =>
        s.className === className
          ? {
              ...s,
              photoUrl: undefined,
              photoDriveFileId: undefined,
              photoFileName: undefined,
            }
          : s
      )
    );
    showToast(`Pas foto siswa kelas ${className} berhasil direset.`);
  };

  // Room CRUD
  const handleAddRoom = (newRoom: Omit<Room, 'id'>) => {
    const created: Room = {
      ...newRoom,
      id: `room-${Date.now()}`,
    };
    const updatedRooms = [...rooms, created];
    setRooms(updatedRooms);
    // If not allocated yet or re-allocating
    showToast(`Ruangan "${newRoom.name}" berhasil ditambahkan.`);
  };

  const handleEditRoom = (updatedRoom: Room) => {
    setRooms((prev) => prev.map((r) => (r.id === updatedRoom.id ? updatedRoom : r)));
    showToast(`Data "${updatedRoom.name}" diperbarui.`);
  };

  const handleDeleteRoom = (id: string) => {
    if (rooms.length <= 1) {
      showToast('Minimal harus ada 1 ruangan ujian!');
      return;
    }
    const updated = rooms.filter((r) => r.id !== id);
    setRooms(updated);
    if (students.length > 0) {
      const { allocatedStudents } = allocateStudentsToRooms(students, updated, settings);
      setStudents(allocatedStudents);
    }
    showToast('Ruangan berhasil dihapus.');
  };

  const handleUpdateRoomsAndReallocate = (newRooms: Room[]) => {
    setRooms(newRooms);
    if (students.length > 0) {
      const { allocatedStudents } = allocateStudentsToRooms(students, newRooms, settings);
      setStudents(allocatedStudents);
    }
  };

  const handleUpdateRoomsMeta = (updatedRooms: Room[], message?: string) => {
    setRooms(updatedRooms);
    if (message) {
      showToast(message);
    }
  };

  const handleUpdateSettingsAndReallocate = (newSettings: ExamSettings) => {
    setSettings(newSettings);
    if (students.length > 0) {
      const { allocatedStudents } = allocateStudentsToRooms(students, rooms, newSettings);
      setStudents(allocatedStudents);
    }
  };

  const handleApplyUniformRoomCapacity = (capacity: number) => {
    const cleanCap = Math.max(1, capacity);
    const updatedRooms = rooms.map((r) => ({ ...r, capacity: cleanCap }));
    setRooms(updatedRooms);
    setSettings((prev) => ({ ...prev, defaultRoomCapacity: cleanCap }));
    if (students.length > 0) {
      const { allocatedStudents } = allocateStudentsToRooms(students, updatedRooms, {
        ...settings,
        defaultRoomCapacity: cleanCap,
      });
      setStudents(allocatedStudents);
    }
    showToast(`Kapasitas seluruh ${rooms.length} ruang disamakan menjadi ${cleanCap} kursi dan dialokasikan ulang.`);
  };

  // Schedule CRUD
  const handleAddSchedule = (newSch: Omit<ExamScheduleItem, 'id'>) => {
    const item: ExamScheduleItem = {
      ...newSch,
      id: `sch-${Date.now()}`,
    };
    setSchedules((prev) => [...prev, item]);
    showToast(`Mata pelajaran "${newSch.subject}" berhasil ditambahkan.`);
  };

  const handleEditSchedule = (updated: ExamScheduleItem) => {
    setSchedules((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    showToast(`Jadwal "${updated.subject}" berhasil diperbarui.`);
  };

  const handleDeleteSchedule = (id: string) => {
    setSchedules((prev) => prev.filter((s) => s.id !== id));
    showToast('Mata pelajaran dihapus dari jadwal.');
  };

  const handleResetSchedule = () => {
    setSchedules(defaultExamSchedule);
    showToast('Jadwal ujian dikembalikan ke daftar standar.');
  };

  const handleSelectRoomForSeating = (roomId: string) => {
    setSelectedRoomId(roomId);
    setActiveTab('seating');
  };

  const handleViewStudentCard = (student: Student) => {
    setActiveSearchStudent(student);
    setIsSearchOpen(true);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen app-canvas text-slate-900 flex flex-col lg:flex-row font-['Plus_Jakarta_Sans',sans-serif]">
        {/* Left Sidebar Navigation */}
        <Header
          settings={settings}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onOpenSearch={() => {
            setActiveSearchStudent(null);
            setIsSearchOpen(true);
          }}
          isAllocated={summary.allocatedStudents > 0}
        />

        {/* Toast Notification */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs px-4 py-3 rounded-xl shadow-xl flex items-center gap-2.5 border border-slate-700/80 ring-1 ring-white/10"
            >
              <span className="w-5 h-5 rounded-full bg-emerald-500/20 flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              </span>
              <span className="font-medium">{toastMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
        {activeTab === 'dashboard' && (
          <AllocationDashboard
            students={students}
            rooms={rooms}
            settings={settings}
            summary={summary}
            onUpdateSettings={setSettings}
            onRunAllocation={handleRunAllocation}
            onResetAllocation={handleResetAllocation}
            onApplyUniformRoomCapacity={handleApplyUniformRoomCapacity}
            onSelectRoomForSeating={handleSelectRoomForSeating}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'circulation' && (
          <ParticipantCirculation
            students={students}
            rooms={rooms}
            settings={settings}
            schedules={schedules}
            onRunAllocation={handleRunAllocation}
            onSelectRoomForSeating={handleSelectRoomForSeating}
            onApplyCirculationDay={handleApplyCirculationDay}
            onUpdateStudents={handleUpdateStudentsFromCirculation}
            onViewStudentCard={handleViewStudentCard}
          />
        )}

        {activeTab === 'seating' && (
          <RoomSeatingMap
            rooms={rooms}
            students={students}
            settings={settings}
            selectedRoomId={selectedRoomId || rooms[0]?.id || ''}
            onSelectRoom={setSelectedRoomId}
            onSwapStudents={handleSwapStudents}
            onOpenPrintPreview={handleOpenPrintPreview}
          />
        )}

        {activeTab === 'students' && (
          <StudentListTable
            students={students}
            rooms={rooms}
            settings={settings}
            schedules={schedules}
            onViewStudentCard={handleViewStudentCard}
            onOpenDrivePhotoModal={() => setIsDrivePhotoModalOpen(true)}
          />
        )}

        {activeTab === 'manage-students' && (
          <StudentManagement
            students={students}
            settings={settings}
            onUpdateSettings={setSettings}
            onAddStudent={handleAddStudent}
            onEditStudent={handleEditStudent}
            onDeleteStudent={handleDeleteStudent}
            onImportStudents={handleImportStudents}
            onLoadSampleStudents={handleLoadSampleStudents}
            onAutoFillAttendance={handleAutoFillAttendance}
            onClearAllStudents={handleClearAllStudents}
            onApplyStudentPhotos={handleApplyStudentPhotos}
            onClearClassPhotos={handleClearClassPhotos}
          />
        )}

        {activeTab === 'rooms' && (
          <RoomManagement
            rooms={rooms}
            schedules={schedules}
            settings={settings}
            onAddRoom={handleAddRoom}
            onEditRoom={handleEditRoom}
            onDeleteRoom={handleDeleteRoom}
            onUpdateRoomsMeta={handleUpdateRoomsMeta}
            onUpdateSettings={setSettings}
          />
        )}

        {activeTab === 'schedule' && (
          <ScheduleManagement
            schedules={schedules}
            settings={settings}
            onAddSchedule={handleAddSchedule}
            onEditSchedule={handleEditSchedule}
            onDeleteSchedule={handleDeleteSchedule}
            onResetSchedule={handleResetSchedule}
          />
        )}

        {activeTab === 'rules' && (
          <RulesAndPreviewMenu
            key={`rules-${restoreRevision}`}
            settings={settings}
            rooms={rooms}
            students={students}
            schedules={schedules}
            onUpdateSettings={handleUpdateSettingsAndReallocate}
            onUpdateSettingsOnly={setSettings}
            onUpdateRooms={handleUpdateRoomsAndReallocate}
            onUpdateRoomsMeta={handleUpdateRoomsMeta}
            initialPreviewDoc={previewLaunchConfig?.docType}
            initialPreviewRoomId={previewLaunchConfig?.roomId}
            previewRequestNonce={previewLaunchConfig?.nonce}
          />
        )}

        {activeTab === 'export' && (
          <ExportCenter
            students={students}
            rooms={rooms}
            settings={settings}
            schedules={schedules}
            onUpdateSettings={setSettings}
            onRestoreBackup={handleRestoreBackup}
            onOpenPrintPreview={handleOpenPrintPreview}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsPage
            settings={settings}
            rooms={rooms}
            students={students}
            schedules={schedules}
            onRestoreBackup={handleRestoreBackup}
            onNotify={showToast}
            onSave={(newSettings) => {
              syncStoredDocumentsWithSettings(settings, newSettings);
              setSettings(newSettings);
              showToast('Pengaturan sekolah, pejabat & tanggal pengesahan berhasil disimpan dan disinkronkan!');
            }}
          />
        )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Student Quick Search & Card Modal */}
      <StudentSearchModal
        isOpen={isSearchOpen}
        onClose={() => {
          setIsSearchOpen(false);
          setActiveSearchStudent(null);
        }}
        students={students}
        rooms={rooms}
        settings={settings}
        schedules={schedules}
        initialStudent={activeSearchStudent}
      />

      {/* Shared Per-Class Google Drive Photo Modal */}
      <StudentDrivePhotoModal
        isOpen={isDrivePhotoModalOpen}
        onClose={() => setIsDrivePhotoModalOpen(false)}
        students={students}
        settings={settings}
        onUpdateSettings={setSettings}
        onApplyStudentPhotos={handleApplyStudentPhotos}
        onClearClassPhotos={handleClearClassPhotos}
      />
      </div>
    </MotionConfig>
  );
}
