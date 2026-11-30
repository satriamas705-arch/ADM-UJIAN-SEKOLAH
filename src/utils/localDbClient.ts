import {
  ExamSettings,
  Room,
  Student,
  ExamScheduleItem,
  DailyRoomJournalRecord,
  HandoverBeritaAcaraRecord,
} from '../types';
import {
  loadJournalRecords,
  loadHandoverRecords,
} from './examDocuments';

export interface LocalDbDataPayload {
  settings: ExamSettings;
  rooms: Room[];
  students: Student[];
  schedules: ExamScheduleItem[];
  journals: Record<string, DailyRoomJournalRecord>;
  handovers: Record<string, HandoverBeritaAcaraRecord>;
}

export interface LocalDbMeta {
  app: string;
  storageType: string;
  folderName: string;
  updatedAt: string;
  counts: {
    students: number;
    rooms: number;
    schedules: number;
    journals: number;
    handovers: number;
  };
  files: string[];
}

export interface LocalDbSnapshotInfo {
  filename: string;
  label: string;
  createdAt: string;
  sizeBytes: number;
  counts: {
    students: number;
    rooms: number;
    schedules: number;
    journals: number;
    handovers: number;
  };
}

export interface LocalDbFetchResponse {
  ok: boolean;
  hasData: boolean;
  folderName: string;
  folderPath: string;
  meta: LocalDbMeta | null;
  data: LocalDbDataPayload | null;
  snapshots: LocalDbSnapshotInfo[];
  error?: string;
}

export function buildLocalDbPayload(
  settings: ExamSettings,
  rooms: Room[],
  students: Student[],
  schedules: ExamScheduleItem[]
): LocalDbDataPayload {
  return {
    settings,
    rooms,
    students,
    schedules,
    journals: loadJournalRecords(),
    handovers: loadHandoverRecords(),
  };
}

export async function fetchLocalDbState(): Promise<LocalDbFetchResponse | null> {
  try {
    const res = await fetch('/api/local-db', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as LocalDbFetchResponse;
    return json.ok ? json : null;
  } catch {
    return null;
  }
}

export async function saveLocalDbState(
  payload: LocalDbDataPayload
): Promise<{ ok: boolean; meta?: LocalDbMeta; error?: string }> {
  try {
    const res = await fetch('/api/local-db', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as { ok: boolean; meta?: LocalDbMeta; error?: string };
    if (!res.ok || !json.ok) {
      return { ok: false, error: json.error || 'Gagal menyimpan ke folder database lokal.' };
    }
    return { ok: true, meta: json.meta };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Server database lokal tidak terjangkau.',
    };
  }
}

export async function createLocalDbSnapshot(
  payload: LocalDbDataPayload,
  label?: string
): Promise<{ ok: boolean; filename?: string; snapshots?: LocalDbSnapshotInfo[]; error?: string }> {
  try {
    const res = await fetch('/api/local-db/snapshots', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        label: label || '',
        data: payload,
      }),
    });
    const json = (await res.json()) as {
      ok: boolean;
      filename?: string;
      snapshots?: LocalDbSnapshotInfo[];
      error?: string;
    };
    if (!res.ok || !json.ok) {
      return { ok: false, error: json.error || 'Gagal membuat snapshot folder.' };
    }
    return json;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menghubungi server database lokal.',
    };
  }
}

export async function restoreLocalDbSnapshot(
  filename: string
): Promise<{ ok: boolean; data?: LocalDbDataPayload; meta?: LocalDbMeta; error?: string }> {
  try {
    const res = await fetch(`/api/local-db/snapshots/${encodeURIComponent(filename)}/restore`, {
      method: 'POST',
      headers: { Accept: 'application/json' },
    });
    const json = (await res.json()) as {
      ok: boolean;
      data?: LocalDbDataPayload;
      meta?: LocalDbMeta;
      error?: string;
    };
    if (!res.ok || !json.ok) {
      return { ok: false, error: json.error || 'Gagal memulihkan snapshot.' };
    }
    return json;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menghubungi server database lokal.',
    };
  }
}

export async function deleteLocalDbSnapshot(
  filename: string
): Promise<{ ok: boolean; snapshots?: LocalDbSnapshotInfo[]; error?: string }> {
  try {
    const res = await fetch(`/api/local-db/snapshots/${encodeURIComponent(filename)}`, {
      method: 'DELETE',
      headers: { Accept: 'application/json' },
    });
    const json = (await res.json()) as {
      ok: boolean;
      snapshots?: LocalDbSnapshotInfo[];
      error?: string;
    };
    if (!res.ok || !json.ok) {
      return { ok: false, error: json.error || 'Gagal menghapus snapshot.' };
    }
    return json;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menghubungi server database lokal.',
    };
  }
}
