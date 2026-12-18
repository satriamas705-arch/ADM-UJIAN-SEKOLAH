import React, { useState, useRef } from 'react';
import {
  Upload,
  Download,
  Plus,
  Trash2,
  Edit,
  RotateCcw,
  Sparkles,
  FileSpreadsheet,
  AlertCircle,
  AlertTriangle,
  Check,
  FolderOpen,
  Image as ImageIcon,
  User,
  Link2,
  Loader2,
} from 'lucide-react';
import { ExamSettings, Student } from '../types';
import { exportStudentTemplateExcel, parseStudentsFromExcel } from '../utils/exportExcel';
import { StudentDrivePhotoModal } from './StudentDrivePhotoModal';
import {
  downloadDriveImageAuto,
  DriveAccessError,
  extractDriveFileId,
  getDriveAccessToken,
  resizeImageBlobToPassportDataUrl,
  signInWithGoogleDrive,
} from '../utils/googleDrivePhotos';

interface StudentManagementProps {
  students: Student[];
  settings: ExamSettings;
  onUpdateSettings: (newSettings: ExamSettings) => void;
  onAddStudent: (student: Omit<Student, 'id'>) => void;
  onEditStudent: (student: Student) => void;
  onDeleteStudent: (id: string) => void;
  onImportStudents: (imported: Student[]) => void;
  onLoadSampleStudents: () => void;
  onAutoFillAttendance?: () => void;
  onClearAllStudents: () => void;
  onApplyStudentPhotos: (
    updates: { studentId: string; photoUrl: string; fileId: string; fileName: string }[],
    classLabel: string
  ) => void;
  onClearClassPhotos: (className: string) => void;
}

export const StudentManagement: React.FC<StudentManagementProps> = ({
  students,
  settings,
  onUpdateSettings,
  onAddStudent,
  onEditStudent,
  onDeleteStudent,
  onImportStudents,
  onLoadSampleStudents,
  onAutoFillAttendance,
  onClearAllStudents,
  onApplyStudentPhotos,
  onClearClassPhotos,
}) => {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isDrivePhotoModalOpen, setIsDrivePhotoModalOpen] = useState(false);
  const [isDeleteAllModalOpen, setIsDeleteAllModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const studentPhotoInputRef = useRef<HTMLInputElement>(null);

  // Form states
  const [formNis, setFormNis] = useState('');
  const [formNisn, setFormNisn] = useState('');
  const [formName, setFormName] = useState('');
  const [formClass, setFormClass] = useState('X MIPA 1');
  const [formAttendanceNo, setFormAttendanceNo] = useState('');
  const [formManualParticipantNo, setFormManualParticipantNo] = useState('');
  const [formGender, setFormGender] = useState<'L' | 'P'>('L');
  const [formPhotoUrl, setFormPhotoUrl] = useState<string | undefined>(undefined);
  const [formPhotoDriveLink, setFormPhotoDriveLink] = useState('');
  const [isFetchingSinglePhoto, setIsFetchingSinglePhoto] = useState(false);
  const [singlePhotoError, setSinglePhotoError] = useState<string | null>(null);

  const getSuggestedAttendanceNo = (cls: string): string => {
    const clean = cls.trim().toLowerCase();
    const inClass = students.filter((s) => s.className.trim().toLowerCase() === clean);
    const maxAbs = inClass.reduce((max, s) => Math.max(max, s.attendanceNo || 0), 0);
    return String(maxAbs > 0 ? maxAbs + 1 : inClass.length + 1);
  };

  const openAddModal = () => {
    const defaultCls = students[0]?.className || 'X MIPA 1';
    setEditingStudent(null);
    setFormNis('');
    setFormNisn('');
    setFormName('');
    setFormClass(defaultCls);
    setFormAttendanceNo(getSuggestedAttendanceNo(defaultCls));
    setFormManualParticipantNo('');
    setFormGender('L');
    setFormPhotoUrl(undefined);
    setFormPhotoDriveLink('');
    setSinglePhotoError(null);
    setIsAddModalOpen(true);
  };

  const openEditModal = (st: Student) => {
    setEditingStudent(st);
    setFormNis(st.nis);
    setFormNisn(st.nisn || '');
    setFormName(st.name);
    setFormClass(st.className);
    setFormAttendanceNo(st.attendanceNo ? String(st.attendanceNo) : '');
    setFormManualParticipantNo(st.manualParticipantNo || '');
    setFormGender(st.gender);
    setFormPhotoUrl(st.photoUrl);
    setFormPhotoDriveLink('');
    setSinglePhotoError(null);
    setIsAddModalOpen(true);
  };

  const handleSingleLocalPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSinglePhotoError(null);
    try {
      const optimized = await resizeImageBlobToPassportDataUrl(file);
      setFormPhotoUrl(optimized);
    } catch (err: unknown) {
      setSinglePhotoError(err instanceof Error ? err.message : 'Gagal memproses foto.');
    }
  };

  const handleFetchSingleDriveFilePhoto = async () => {
    const fileId = extractDriveFileId(formPhotoDriveLink);
    if (!fileId) {
      setSinglePhotoError(
        'Link file Google Drive tidak valid. Contoh: https://drive.google.com/file/d/1AbCd.../view'
      );
      return;
    }
    setIsFetchingSinglePhoto(true);
    setSinglePhotoError(null);
    try {
      let token = getDriveAccessToken();
      let dataUrl: string;
      try {
        dataUrl = await downloadDriveImageAuto(fileId, token);
      } catch (err) {
        if (err instanceof DriveAccessError && err.requiresAuth && !token) {
          const authRes = await signInWithGoogleDrive();
          token = authRes.accessToken;
          dataUrl = await downloadDriveImageAuto(fileId, token);
        } else {
          throw err;
        }
      }
      setFormPhotoUrl(dataUrl);
      setFormPhotoDriveLink('');
    } catch (err: unknown) {
      setSinglePhotoError(
        err instanceof Error ? err.message : 'Gagal mengambil foto dari link Drive.'
      );
    } finally {
      setIsFetchingSinglePhoto(false);
    }
  };

  const handleSaveStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formNis.trim() || !formName.trim()) {
      return;
    }

    const parsedAttendance = parseInt(formAttendanceNo.trim(), 10);
    const attendanceNo = !isNaN(parsedAttendance) && parsedAttendance > 0 ? parsedAttendance : undefined;
    const manualParticipantNo = formManualParticipantNo.trim() || undefined;

    if (editingStudent) {
      onEditStudent({
        ...editingStudent,
        nis: formNis.trim(),
        nisn: formNisn.trim() || undefined,
        name: formName.trim(),
        className: formClass.trim(),
        attendanceNo,
        manualParticipantNo,
        participantNo: manualParticipantNo
          ? manualParticipantNo
          : editingStudent.manualParticipantNo
          ? undefined
          : editingStudent.participantNo,
        gender: formGender,
        photoUrl: formPhotoUrl,
      });
    } else {
      onAddStudent({
        nis: formNis.trim(),
        nisn: formNisn.trim() || undefined,
        name: formName.trim(),
        className: formClass.trim(),
        attendanceNo,
        manualParticipantNo,
        participantNo: manualParticipantNo,
        gender: formGender,
        photoUrl: formPhotoUrl,
      });
    }

    setIsAddModalOpen(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    setImportError(null);
    setImportSuccess(null);

    try {
      const parsed = await parseStudentsFromExcel(file);
      onImportStudents(parsed);
      setImportSuccess(`Berhasil mengimpor ${parsed.length} siswa dari file Excel!`);
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Gagal membaca file Excel';
      setImportError(errorMsg);
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Kelola Master Data Siswa
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Tambah manual, impor dari Excel (.xlsx/.csv), atau gunakan template resmi
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Hidden File Input */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept=".xlsx, .xls, .csv"
            className="hidden"
          />

          <button
            onClick={exportStudentTemplateExcel}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-md transition-colors"
            title="Download Template Format Excel untuk Siswa"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Download Template Excel</span>
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isImporting}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md transition-colors"
          >
            <Upload className="w-3.5 h-3.5 text-slate-700" />
            <span>{isImporting ? 'Mengimpor...' : 'Impor Excel / CSV'}</span>
          </button>

          <button
            onClick={() => setIsDrivePhotoModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-300 rounded-md transition-colors"
            title="Upload & cocokkan pas foto siswa dari link Google Drive per kelas"
          >
            <FolderOpen className="w-3.5 h-3.5 text-indigo-600" />
            <span>Upload Foto (Link Drive)</span>
          </button>

          <button
            onClick={openAddModal}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Siswa</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
      {importSuccess && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg p-3 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600" />
            <span>{importSuccess}</span>
          </div>
          <button onClick={() => setImportSuccess(null)} className="text-emerald-700 font-bold">
            &times;
          </button>
        </div>
      )}

      {importError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-900 rounded-lg p-3 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600" />
            <span>{importError}</span>
          </div>
          <button onClick={() => setImportError(null)} className="text-rose-700 font-bold">
            &times;
          </button>
        </div>
      )}

      {/* Quick sample bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-slate-500">
            Total Siswa Terdaftar: <strong className="text-slate-900 font-mono">{students.length}</strong> orang
          </span>
          <span className="text-slate-300">|</span>
          <span className="text-slate-500">
            Pas Foto Terpasang:{' '}
            <strong className="text-indigo-700 font-mono">
              {students.filter((s) => Boolean(s.photoUrl)).length}
            </strong>{' '}
            / {students.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {students.length > 0 && onAutoFillAttendance && (
            <button
              type="button"
              onClick={onAutoFillAttendance}
              className="px-2.5 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50/70 hover:bg-indigo-100 border border-indigo-200 rounded transition-colors flex items-center gap-1.5"
              title="Isi otomatis nomor absen 01..N per kelas berdasarkan urutan siswa"
            >
              <RotateCcw className="w-3.5 h-3.5 text-indigo-600" />
              <span>Auto-Isi No. Absen</span>
            </button>
          )}

          <button
            onClick={onLoadSampleStudents}
            className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 border border-slate-200 rounded transition-colors flex items-center gap-1.5"
            title="Muat 80 data siswa sampel untuk 4 kelas"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            <span>Muat Data Sampel (80 Siswa)</span>
          </button>

          {students.length > 0 && (
            <button
              onClick={() => setIsDeleteAllModalOpen(true)}
              className="px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50/60 hover:bg-rose-100/80 border border-rose-300 rounded transition-colors flex items-center gap-1.5 shadow-2xs"
              title="Hapus semua data siswa dari sistem"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-600" />
              <span>Hapus Semua Siswa</span>
            </button>
          )}
        </div>
      </div>

      {/* Student List Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100/75 border-b border-slate-200 text-slate-700 font-semibold">
              <tr>
                <th className="py-2.5 px-3 w-12 text-center">No</th>
                <th className="py-2.5 px-3 w-14 text-center">Foto</th>
                <th className="py-2.5 px-3">NIS</th>
                <th className="py-2.5 px-3">NISN</th>
                <th className="py-2.5 px-3">Nama Lengkap</th>
                <th className="py-2.5 px-3 w-12 text-center">L/P</th>
                <th className="py-2.5 px-3">Kelas</th>
                <th className="py-2.5 px-3 w-20 text-center">No. Absen</th>
                <th className="py-2.5 px-3">No. Ujian Manual</th>
                <th className="py-2.5 px-3 text-right pr-4">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {students.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-500">
                    <p className="font-semibold text-slate-700">Belum ada data siswa.</p>
                    <p className="text-2xs text-slate-400 mt-1">
                      Klik "Tambah Siswa", "Impor Excel / CSV", atau "Muat Data Sampel" di atas.
                    </p>
                  </td>
                </tr>
              ) : (
                students.map((student, idx) => (
                  <tr key={student.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2 px-3 text-center text-slate-500 font-mono tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-1.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => openEditModal(student)}
                        className="w-8 h-10 mx-auto rounded border border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden hover:border-slate-500 transition-colors"
                        title={student.photoUrl ? 'Klik untuk ubah foto siswa' : 'Belum ada foto (klik untuk unggah)'}
                      >
                        {student.photoUrl ? (
                          <img
                            src={student.photoUrl}
                            alt={student.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-4 h-4 text-slate-300" />
                        )}
                      </button>
                    </td>
                    <td className="py-2 px-3 font-mono font-semibold text-slate-900">
                      {student.nis}
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-500">
                      {student.nisn || '-'}
                    </td>
                    <td className="py-2 px-3 font-medium text-slate-900">
                      {student.name}
                    </td>
                    <td className="py-2 px-3 text-center font-mono">
                      <span
                        className={`font-semibold ${
                          student.gender === 'L' ? 'text-sky-700' : 'text-rose-700'
                        }`}
                      >
                        {student.gender}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-slate-700">
                      {student.className}
                    </td>
                    <td className="py-2 px-3 text-center font-mono tabular-nums font-semibold text-slate-800">
                      {student.attendanceNo ? String(student.attendanceNo).padStart(2, '0') : '-'}
                    </td>
                    <td className="py-2 px-3 font-mono text-xs">
                      {student.manualParticipantNo ? (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold">
                          {student.manualParticipantNo}
                        </span>
                      ) : (
                        <span className="text-slate-400">Otomatis</span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right pr-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => openEditModal(student)}
                          className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded"
                          title="Edit Siswa"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onDeleteStudent(student.id)}
                          className="p-1 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded"
                          title="Hapus Siswa"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Student Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-start justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editingStudent ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
              </h3>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-semibold p-1"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSaveStudent} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nomor Induk Siswa (NIS) *
                  </label>
                  <input
                    type="text"
                    required
                    value={formNis}
                    onChange={(e) => setFormNis(e.target.value)}
                    placeholder="Contoh: 240101"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    NISN (Opsional)
                  </label>
                  <input
                    type="text"
                    value={formNisn}
                    onChange={(e) => setFormNisn(e.target.value)}
                    placeholder="Contoh: 0089123401"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nama Lengkap Siswa *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Nama Lengkap Siswa"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kelas / Rombel *
                  </label>
                  <input
                    type="text"
                    required
                    value={formClass}
                    onChange={(e) => {
                      const nextClass = e.target.value;
                      setFormClass(nextClass);
                      if (!editingStudent) {
                        setFormAttendanceNo(getSuggestedAttendanceNo(nextClass));
                      }
                    }}
                    placeholder="X MIPA 1"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    No. Absen Kelas
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={formAttendanceNo}
                    onChange={(e) => setFormAttendanceNo(e.target.value)}
                    placeholder="1"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Jenis Kelamin *
                  </label>
                  <select
                    value={formGender}
                    onChange={(e) => setFormGender(e.target.value as 'L' | 'P')}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:border-slate-900 focus:outline-none"
                  >
                    <option value="L">Laki-Laki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  No. Ujian Manual (Opsional)
                </label>
                <input
                  type="text"
                  value={formManualParticipantNo}
                  onChange={(e) => setFormManualParticipantNo(e.target.value)}
                  placeholder="Kosongkan untuk generate otomatis sesuai format ujian"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono focus:border-slate-900 focus:outline-none"
                />
                <p className="text-2xs text-slate-400 mt-1">
                  Jika diisi, nomor ini dapat dipertahankan saat pembagian ruang otomatis dijalankan.
                </p>
              </div>

              {/* Pas Foto Siswa (Upload lokal atau Link File Google Drive) */}
              <div className="pt-2 border-t border-slate-200 space-y-2">
                <label className="block font-semibold text-slate-700">
                  Pas Foto Siswa 2x3 (Opsional)
                </label>
                <input
                  type="file"
                  ref={studentPhotoInputRef}
                  onChange={handleSingleLocalPhotoUpload}
                  accept="image/*"
                  className="hidden"
                />
                <div className="flex items-start gap-3">
                  <div className="w-14 h-18 rounded border border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                    {formPhotoUrl ? (
                      <img
                        src={formPhotoUrl}
                        alt="Pas Foto"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-slate-300" />
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => studentPhotoInputRef.current?.click()}
                        className="flex items-center gap-1 px-2.5 py-1.5 text-2xs font-semibold bg-white hover:bg-slate-100 border border-slate-300 rounded text-slate-800"
                      >
                        <Upload className="w-3 h-3" />
                        <span>{formPhotoUrl ? 'Ganti Foto' : 'Unggah File'}</span>
                      </button>
                      {formPhotoUrl && (
                        <button
                          type="button"
                          onClick={() => setFormPhotoUrl(undefined)}
                          className="px-2 py-1.5 text-2xs font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 rounded"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="relative flex-1">
                        <Link2 className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                        <input
                          type="url"
                          value={formPhotoDriveLink}
                          onChange={(e) => setFormPhotoDriveLink(e.target.value)}
                          placeholder="Atau link file Google Drive..."
                          className="w-full pl-6 pr-2 py-1 text-2xs border border-slate-300 rounded focus:border-slate-900 focus:outline-none font-mono"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleFetchSingleDriveFilePhoto}
                        disabled={!formPhotoDriveLink.trim() || isFetchingSinglePhoto}
                        className="px-2 py-1 text-2xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 rounded shrink-0 flex items-center gap-1"
                      >
                        {isFetchingSinglePhoto && <Loader2 className="w-3 h-3 animate-spin" />}
                        <span>Ambil</span>
                      </button>
                    </div>
                    {singlePhotoError && (
                      <p className="text-2xs text-rose-600">{singlePhotoError}</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors"
                >
                  Simpan Siswa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Per-Class Google Drive Photo Import Modal */}
      <StudentDrivePhotoModal
        isOpen={isDrivePhotoModalOpen}
        onClose={() => setIsDrivePhotoModalOpen(false)}
        students={students}
        settings={settings}
        onUpdateSettings={onUpdateSettings}
        onApplyStudentPhotos={onApplyStudentPhotos}
        onClearClassPhotos={onClearClassPhotos}
      />

      {/* Delete All Students Confirmation Modal */}
      {isDeleteAllModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">
                  Hapus Semua Data Siswa?
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Tindakan ini akan menghapus <strong>{students.length} siswa</strong> yang terdaftar secara permanen beserta nomor peserta dan alokasi tempat duduknya.
                </p>
              </div>
            </div>

            <div className="bg-rose-50 border border-rose-200/80 rounded-lg p-3 text-xs text-rose-800 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                Catatan:
              </p>
              <p className="text-rose-700">
                Setelah dihapus, Anda dapat menginput siswa baru secara manual, mengimpor file Excel (.xlsx/.csv), atau menekan tombol <em>"Muat Data Sampel (80 Siswa)"</em> untuk mengisi data kembali.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setIsDeleteAllModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearAllStudents();
                  setIsDeleteAllModalOpen(false);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-md transition-colors flex items-center gap-1.5 shadow-xs"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Ya, Hapus Semua Siswa</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
