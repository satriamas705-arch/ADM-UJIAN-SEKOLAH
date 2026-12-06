import React, { useState, useRef, useEffect } from 'react';
import { Save, Upload, Trash2, RotateCcw, Building2, FileSignature } from 'lucide-react';
import { ExamSettings, Room, Student, ExamScheduleItem } from '../types';
import { extractCityFromAddress } from '../utils/examDocuments';
import { ExamBackupData } from '../utils/backupRestore';
import { processStampFileToTransparentPng } from '../utils/imageTransparency';
import { BackupRestoreCard } from './BackupRestoreCard';

interface SettingsPageProps {
  settings: ExamSettings;
  rooms?: Room[];
  students?: Student[];
  schedules?: ExamScheduleItem[];
  onSave: (newSettings: ExamSettings) => void;
  onRestoreBackup?: (data: ExamBackupData, sourceFormat: 'json' | 'sql') => void;
  onNotify?: (message: string) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  rooms = [],
  students = [],
  schedules = [],
  onSave,
  onRestoreBackup,
  onNotify,
}) => {
  const [formData, setFormData] = useState<ExamSettings>({ ...settings });
  const [uploadError, setUploadError] = useState<string | null>(null);
  const headmasterSigRef = useRef<HTMLInputElement>(null);
  const committeeSigRef = useRef<HTMLInputElement>(null);
  const stampRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setFormData({ ...settings });
    setUploadError(null);
  }, [settings]);

  const handleAssetUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'headmasterSignature' | 'committeeSignature' | 'schoolStamp',
    label: string
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setUploadError(`Ukuran ${label} maksimal 2MB.`);
      return;
    }
    setUploadError(null);
    if (field === 'schoolStamp') {
      try {
        const transparentPng = await processStampFileToTransparentPng(file);
        setFormData((prev) => ({ ...prev, schoolStamp: transparentPng }));
        return;
      } catch {
        // Fall back to direct Data URL read below if canvas decode fails
      }
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = ev.target?.result as string;
      if (result) {
        setFormData((prev) => ({ ...prev, [field]: result }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleResetForm = () => {
    setFormData({ ...settings });
    setUploadError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Pengaturan Profil Sekolah &amp; Ujian
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Data ini akan dicetak pada kop surat Excel, lembar PDF, berita acara, dan kartu ujian
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleResetForm}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-md transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
          <button
            type="submit"
            form="settings-page-form"
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-slate-900 hover:from-indigo-500 hover:to-slate-800 rounded-lg transition-all shadow-sm"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Simpan Perubahan</span>
          </button>
        </div>
      </div>

      {/* Stacked Content Layout */}
      <div className="max-w-4xl space-y-6">
        <form
          id="settings-page-form"
          onSubmit={handleSubmit}
          className="space-y-5 text-xs"
        >
          {/* Card 1: Identitas Sekolah & Ujian */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-xs">
            <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100">
              <Building2 className="w-4 h-4 text-slate-700" />
              <h2 className="text-sm font-bold text-slate-900">
                Identitas Sekolah &amp; Pelaksanaan Ujian
              </h2>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Nama Resmi Sekolah / Lembaga
              </label>
              <input
                type="text"
                required
                value={formData.schoolName}
                onChange={(e) => setFormData({ ...formData, schoolName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Alamat Lengkap Sekolah
              </label>
              <input
                type="text"
                required
                value={formData.schoolAddress}
                onChange={(e) => setFormData({ ...formData, schoolAddress: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nama Kegiatan Ujian / Asesmen *
                </label>
                <input
                  type="text"
                  required
                  value={formData.activityName || formData.examTitle}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      activityName: e.target.value,
                      examTitle: e.target.value,
                    })
                  }
                  placeholder="Contoh: Penilaian Akhir Semester (PAS) Ganjil"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tahun Ajaran (TA) *
                </label>
                <input
                  type="text"
                  required
                  value={formData.academicYear}
                  onChange={(e) => setFormData({ ...formData, academicYear: e.target.value })}
                  placeholder="Contoh: 2026/2027"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:border-slate-900 focus:outline-none font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tanggal Pelaksanaan
                </label>
                <input
                  type="text"
                  required
                  value={formData.examDate}
                  onChange={(e) => setFormData({ ...formData, examDate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Sesi Ujian / Waktu
                </label>
                <input
                  type="text"
                  required
                  value={formData.examSession}
                  onChange={(e) => setFormData({ ...formData, examSession: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Card 2: Penandatangan & Stempel */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-xs">
            <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100">
              <FileSignature className="w-4 h-4 text-slate-700" />
              <h2 className="text-sm font-bold text-slate-900">
                Penandatangan Dokumen &amp; Berita Acara
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nama Kepala Sekolah
                </label>
                <input
                  type="text"
                  value={formData.headmaster}
                  onChange={(e) => setFormData({ ...formData, headmaster: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  NIP Kepala Sekolah
                </label>
                <input
                  type="text"
                  value={formData.headmasterNip}
                  onChange={(e) => setFormData({ ...formData, headmasterNip: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:border-slate-900 focus:outline-none font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Ketua Panitia Ujian
                </label>
                <input
                  type="text"
                  value={formData.committeeHead}
                  onChange={(e) => setFormData({ ...formData, committeeHead: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  NIP Ketua Panitia
                </label>
                <input
                  type="text"
                  value={formData.committeeNip}
                  onChange={(e) => setFormData({ ...formData, committeeNip: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:border-slate-900 focus:outline-none font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tempat / Kota Penandatanganan
                </label>
                <input
                  type="text"
                  value={formData.signatureCity ?? ''}
                  onChange={(e) => setFormData({ ...formData, signatureCity: e.target.value })}
                  placeholder={`Otomatis: ${extractCityFromAddress(formData.schoolAddress)}`}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tanggal Penandatanganan
                </label>
                <input
                  type="text"
                  value={formData.signatureDate ?? ''}
                  onChange={(e) => setFormData({ ...formData, signatureDate: e.target.value })}
                  placeholder="Contoh: 20 Oktober 2026"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            {/* TTD & Stempel Sekolah Uploads */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-700">
                  TTD Pejabat &amp; Stempel Sekolah (PNG/JPG maks. 2MB)
                </span>
                {uploadError && (
                  <span className="text-[11px] text-rose-600 font-medium">{uploadError}</span>
                )}
              </div>

              <input
                type="file"
                ref={headmasterSigRef}
                onChange={(e) =>
                  handleAssetUpload(e, 'headmasterSignature', 'TTD Kepala Sekolah')
                }
                accept="image/png,image/jpeg,image/webp,image/*"
                className="hidden"
              />
              <input
                type="file"
                ref={committeeSigRef}
                onChange={(e) =>
                  handleAssetUpload(e, 'committeeSignature', 'TTD Ketua Panitia')
                }
                accept="image/png,image/jpeg,image/webp,image/*"
                className="hidden"
              />
              <input
                type="file"
                ref={stampRef}
                onChange={(e) => handleAssetUpload(e, 'schoolStamp', 'Stempel Sekolah')}
                accept="image/png,image/jpeg,image/webp,image/*"
                className="hidden"
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    field: 'headmasterSignature' as const,
                    label: 'TTD Kepsek',
                    ref: headmasterSigRef,
                  },
                  {
                    field: 'committeeSignature' as const,
                    label: 'TTD Ketua Panitia',
                    ref: committeeSigRef,
                  },
                  {
                    field: 'schoolStamp' as const,
                    label: 'Stempel Sekolah',
                    ref: stampRef,
                  },
                ].map((item) => {
                  const val = formData[item.field];
                  return (
                    <div
                      key={item.field}
                      className="border border-slate-200 rounded-lg p-2.5 bg-slate-50 flex flex-col gap-2"
                    >
                      <span className="text-[11px] font-bold text-slate-700 truncate">
                        {item.label}
                      </span>
                      <div className="h-16 bg-white border border-dashed border-slate-300 rounded flex items-center justify-center p-1.5 overflow-hidden">
                        {val ? (
                          <img
                            src={val}
                            alt={item.label}
                            className="max-h-full max-w-full object-contain"
                          />
                        ) : (
                          <span className="text-[11px] text-slate-400">Kosong</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => item.ref.current?.click()}
                          className="flex-1 flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-semibold bg-white hover:bg-slate-100 border border-slate-300 rounded text-slate-800"
                        >
                          <Upload className="w-3 h-3" />
                          <span>{val ? 'Ganti' : 'Unggah'}</span>
                        </button>
                        {val && (
                          <button
                            type="button"
                            onClick={() =>
                              setFormData((prev) => ({ ...prev, [item.field]: undefined }))
                            }
                            className="p-1.5 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded"
                            title={`Hapus ${item.label}`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={handleResetForm}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
              >
                Reset
              </button>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-slate-900 hover:from-indigo-500 hover:to-slate-800 rounded-lg transition-all shadow-sm"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan Perubahan</span>
              </button>
            </div>
          </div>
        </form>

        {/* Backup & Restore Database below TTD Pejabat */}
        {onRestoreBackup && (
          <BackupRestoreCard
            settings={formData}
            rooms={rooms}
            students={students}
            schedules={schedules}
            onRestoreBackup={onRestoreBackup}
            onNotify={onNotify}
          />
        )}
      </div>
    </div>
  );
};
