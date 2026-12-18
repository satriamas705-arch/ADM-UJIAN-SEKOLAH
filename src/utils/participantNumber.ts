import { ExamSettings, ParticipantNumberFormatPreset, Student } from '../types';

export interface ParticipantFormatPresetOption {
  id: ParticipantNumberFormatPreset;
  label: string;
  pattern: string;
  description: string;
}

export const PARTICIPANT_FORMAT_PRESETS: ParticipantFormatPresetOption[] = [
  {
    id: 'prefix-room-seat',
    label: 'Standar Ruang & Meja',
    pattern: '{PREFIX}-{RUANG}-{KURSI}',
    description: 'Contoh: UJN-R01-01 (Awalan, Kode Ruang, Nomor Meja)',
  },
  {
    id: 'prefix-seq',
    label: 'Nomor Urut Global',
    pattern: '{PREFIX}-{URUT}',
    description: 'Contoh: UJN-001 (Awalan diikuti nomor urut seluruh peserta)',
  },
  {
    id: 'prefix-year-room-seat',
    label: 'Tahun, Ruang & Meja',
    pattern: '{PREFIX}-{TAHUN}-{RUANG}-{KURSI}',
    description: 'Contoh: UJN-26-R01-01 (Menyertakan 2 digit tahun ajaran)',
  },
  {
    id: 'class-absen',
    label: 'Kode Kelas & Absen',
    pattern: '{PREFIX}-{KELAS}-{ABSEN}',
    description: 'Contoh: UJN-XMIPA1-01 (Menggunakan kelas dan nomor absen)',
  },
  {
    id: 'nis-based',
    label: 'Berbasis NIS Siswa',
    pattern: '{PREFIX}-{NIS}',
    description: 'Contoh: UJN-240101 (Awalan diikuti NIS resmi siswa)',
  },
  {
    id: 'custom',
    label: 'Format Manual (Kustom)',
    pattern: '{PREFIX}-{RUANG}-{KURSI}',
    description: 'Tentukan pola format nomor ujian sendiri secara manual',
  },
];

export const PARTICIPANT_PATTERN_TOKENS: { token: string; label: string; sample: string }[] = [
  { token: '{PREFIX}', label: 'Kode Awalan', sample: 'UJN' },
  { token: '{RUANG}', label: 'Kode Ruang', sample: 'R01' },
  { token: '{KURSI}', label: 'No. Meja', sample: '01' },
  { token: '{URUT}', label: 'Urut Global', sample: '001' },
  { token: '{KELAS}', label: 'Kode Kelas', sample: 'XMIPA1' },
  { token: '{ABSEN}', label: 'No. Absen', sample: '01' },
  { token: '{NIS}', label: 'NIS Siswa', sample: '240101' },
  { token: '{TAHUN}', label: 'Tahun (2 Digit)', sample: '26' },
];

export function resolvePatternForSettings(settings: Partial<ExamSettings>): string {
  const preset = settings.participantFormatPreset || 'prefix-room-seat';
  if (preset === 'custom') {
    const custom = settings.participantCustomPattern?.trim();
    return custom && custom.length > 0 ? custom : '{PREFIX}-{RUANG}-{KURSI}';
  }
  const found = PARTICIPANT_FORMAT_PRESETS.find((p) => p.id === preset);
  return found ? found.pattern : '{PREFIX}-{RUANG}-{KURSI}';
}

function extractShortYear(academicYear?: string): string {
  const match = (academicYear || '').match(/20(\d{2})/);
  if (match) return match[1];
  const twoDigits = (academicYear || '').match(/(\d{2})/);
  if (twoDigits) return twoDigits[1];
  return String(new Date().getFullYear()).slice(-2);
}

export function formatParticipantNumber(params: {
  student: Pick<Student, 'nis' | 'className' | 'attendanceNo' | 'manualParticipantNo'>;
  roomCode: string;
  seatNumber: number;
  globalIndex: number;
  settings: Partial<ExamSettings>;
}): string {
  const { student, roomCode, seatNumber, globalIndex, settings } = params;

  const preserveManual = settings.preserveManualParticipantNo !== false;
  if (preserveManual && student.manualParticipantNo?.trim()) {
    return student.manualParticipantNo.trim();
  }

  const digits = settings.participantNumberDigits || 2;
  const seqDigits = Math.max(3, digits);
  const prefix = (settings.participantPrefix || 'UJN').trim() || 'UJN';
  const cleanClass = (student.className || 'UMUM').replace(/\s+/g, '').toUpperCase();
  const absenNum = student.attendanceNo && student.attendanceNo > 0 ? student.attendanceNo : seatNumber;
  const pattern = resolvePatternForSettings(settings);

  return pattern
    .replace(/\{PREFIX\}/gi, prefix)
    .replace(/\{RUANG\}/gi, roomCode)
    .replace(/\{KURSI\}/gi, String(seatNumber).padStart(digits, '0'))
    .replace(/\{URUT\}/gi, String(globalIndex).padStart(seqDigits, '0'))
    .replace(/\{KELAS\}/gi, cleanClass)
    .replace(/\{ABSEN\}/gi, String(absenNum).padStart(digits, '0'))
    .replace(/\{NIS\}/gi, student.nis || '')
    .replace(/\{TAHUN\}/gi, extractShortYear(settings.academicYear));
}
