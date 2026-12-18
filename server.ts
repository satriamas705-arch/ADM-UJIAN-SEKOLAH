import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;
const WORKSPACE_ROOT = process.cwd();
const DB_ROOT_DIR = path.resolve(WORKSPACE_ROOT, 'local-db');
const SNAPSHOTS_DIR = path.resolve(DB_ROOT_DIR, 'snapshots');

const COLLECTION_FILES = {
  settings: 'settings.json',
  rooms: 'rooms.json',
  students: 'students.json',
  schedules: 'schedules.json',
  journals: 'journals.json',
  handovers: 'handovers.json',
} as const;

const META_FILE = 'db-meta.json';

interface LocalDbPayload {
  settings: Record<string, unknown>;
  rooms: unknown[];
  students: unknown[];
  schedules: unknown[];
  journals: Record<string, unknown>;
  handovers: Record<string, unknown>;
}

interface LocalDbMeta {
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

interface SnapshotInfo {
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

// Serialize disk writes so concurrent requests never race
let writeQueue: Promise<void> = Promise.resolve();

function enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(task, task);
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

async function ensureDbDirectories(): Promise<void> {
  await fs.promises.mkdir(DB_ROOT_DIR, { recursive: true });
  await fs.promises.mkdir(SNAPSHOTS_DIR, { recursive: true });
}

async function atomicWriteJson(targetPath: string, data: unknown): Promise<void> {
  const parentDir = path.dirname(targetPath);
  if (!targetPath.startsWith(DB_ROOT_DIR + path.sep)) {
    throw new Error('Target path escapes local-db directory');
  }
  await fs.promises.mkdir(parentDir, { recursive: true });
  const tempPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  await fs.promises.writeFile(tempPath, JSON.stringify(data, null, 2), 'utf8');
  await fs.promises.rename(tempPath, targetPath);
}

async function readJsonIfExists<T>(filePath: string): Promise<T | null> {
  try {
    const raw = await fs.promises.readFile(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch (err) {
    const nodeErr = err as NodeJS.ErrnoException;
    if (nodeErr && nodeErr.code === 'ENOENT') {
      return null;
    }
    throw err;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function validateLocalDbPayload(body: unknown): LocalDbPayload | null {
  if (!isPlainObject(body)) return null;
  const { settings, rooms, students, schedules, journals, handovers } = body;
  if (!isPlainObject(settings)) return null;
  if (!Array.isArray(rooms)) return null;
  if (!Array.isArray(students)) return null;
  if (!Array.isArray(schedules)) return null;
  if (journals !== undefined && !isPlainObject(journals)) return null;
  if (handovers !== undefined && !isPlainObject(handovers)) return null;

  return {
    settings,
    rooms,
    students,
    schedules,
    journals: isPlainObject(journals) ? journals : {},
    handovers: isPlainObject(handovers) ? handovers : {},
  };
}

function buildMeta(payload: LocalDbPayload): LocalDbMeta {
  return {
    app: 'SISPRAK-RUANG-UJIAN',
    storageType: 'local-folder-json-db',
    folderName: 'local-db',
    updatedAt: new Date().toISOString(),
    counts: {
      students: payload.students.length,
      rooms: payload.rooms.length,
      schedules: payload.schedules.length,
      journals: Object.keys(payload.journals).length,
      handovers: Object.keys(payload.handovers).length,
    },
    files: [
      COLLECTION_FILES.settings,
      COLLECTION_FILES.rooms,
      COLLECTION_FILES.students,
      COLLECTION_FILES.schedules,
      COLLECTION_FILES.journals,
      COLLECTION_FILES.handovers,
      META_FILE,
    ],
  };
}

async function writeFullDatabase(payload: LocalDbPayload): Promise<LocalDbMeta> {
  await ensureDbDirectories();
  const meta = buildMeta(payload);

  await atomicWriteJson(path.join(DB_ROOT_DIR, COLLECTION_FILES.settings), payload.settings);
  await atomicWriteJson(path.join(DB_ROOT_DIR, COLLECTION_FILES.rooms), payload.rooms);
  await atomicWriteJson(path.join(DB_ROOT_DIR, COLLECTION_FILES.students), payload.students);
  await atomicWriteJson(path.join(DB_ROOT_DIR, COLLECTION_FILES.schedules), payload.schedules);
  await atomicWriteJson(path.join(DB_ROOT_DIR, COLLECTION_FILES.journals), payload.journals);
  await atomicWriteJson(path.join(DB_ROOT_DIR, COLLECTION_FILES.handovers), payload.handovers);
  await atomicWriteJson(path.join(DB_ROOT_DIR, META_FILE), meta);

  return meta;
}

async function readFullDatabase(): Promise<{
  hasData: boolean;
  data: LocalDbPayload | null;
  meta: LocalDbMeta | null;
}> {
  await ensureDbDirectories();

  const [settings, rooms, students, schedules, journals, handovers, meta] = await Promise.all([
    readJsonIfExists<Record<string, unknown>>(path.join(DB_ROOT_DIR, COLLECTION_FILES.settings)),
    readJsonIfExists<unknown[]>(path.join(DB_ROOT_DIR, COLLECTION_FILES.rooms)),
    readJsonIfExists<unknown[]>(path.join(DB_ROOT_DIR, COLLECTION_FILES.students)),
    readJsonIfExists<unknown[]>(path.join(DB_ROOT_DIR, COLLECTION_FILES.schedules)),
    readJsonIfExists<Record<string, unknown>>(path.join(DB_ROOT_DIR, COLLECTION_FILES.journals)),
    readJsonIfExists<Record<string, unknown>>(path.join(DB_ROOT_DIR, COLLECTION_FILES.handovers)),
    readJsonIfExists<LocalDbMeta>(path.join(DB_ROOT_DIR, META_FILE)),
  ]);

  if (!settings && !rooms && !students && !schedules) {
    return { hasData: false, data: null, meta: null };
  }

  const payload: LocalDbPayload = {
    settings: isPlainObject(settings) ? settings : {},
    rooms: Array.isArray(rooms) ? rooms : [],
    students: Array.isArray(students) ? students : [],
    schedules: Array.isArray(schedules) ? schedules : [],
    journals: isPlainObject(journals) ? journals : {},
    handovers: isPlainObject(handovers) ? handovers : {},
  };

  return {
    hasData: true,
    data: payload,
    meta: meta || buildMeta(payload),
  };
}

function resolveSafeSnapshotPath(filename: string): string | null {
  if (!filename || typeof filename !== 'string') return null;
  const trimmed = filename.trim();
  if (!/^[a-zA-Z0-9._-]{1,120}\.json$/.test(trimmed)) return null;
  if (trimmed.includes('..') || trimmed.includes('/') || trimmed.includes('\\')) return null;

  const resolved = path.resolve(SNAPSHOTS_DIR, trimmed);
  if (!resolved.startsWith(SNAPSHOTS_DIR + path.sep)) return null;
  return resolved;
}

function sanitizeLabelSlug(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

function formatSnapshotSlug(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
}

async function listSnapshots(): Promise<SnapshotInfo[]> {
  await ensureDbDirectories();
  const entries = await fs.promises.readdir(SNAPSHOTS_DIR, { withFileTypes: true });
  const jsonFiles = entries.filter((e) => e.isFile() && e.name.endsWith('.json'));

  const infos: SnapshotInfo[] = [];
  for (const entry of jsonFiles) {
    const filePath = resolveSafeSnapshotPath(entry.name);
    if (!filePath) continue;
    try {
      const [stat, content] = await Promise.all([
        fs.promises.stat(filePath),
        readJsonIfExists<Record<string, unknown>>(filePath),
      ]);
      const dataNode = content && isPlainObject(content.data) ? content.data : content;
      const roomsArr = dataNode && Array.isArray(dataNode.rooms) ? dataNode.rooms : [];
      const studentsArr = dataNode && Array.isArray(dataNode.students) ? dataNode.students : [];
      const schedulesArr = dataNode && Array.isArray(dataNode.schedules) ? dataNode.schedules : [];
      const journalsObj = dataNode && isPlainObject(dataNode.journals) ? dataNode.journals : {};
      const handoversObj = dataNode && isPlainObject(dataNode.handovers) ? dataNode.handovers : {};

      infos.push({
        filename: entry.name,
        label:
          content && typeof content.label === 'string' && content.label.trim()
            ? content.label.trim()
            : entry.name.replace(/\.json$/i, ''),
        createdAt:
          content && typeof content.createdAt === 'string'
            ? content.createdAt
            : stat.mtime.toISOString(),
        sizeBytes: stat.size,
        counts: {
          students: studentsArr.length,
          rooms: roomsArr.length,
          schedules: schedulesArr.length,
          journals: Object.keys(journalsObj).length,
          handovers: Object.keys(handoversObj).length,
        },
      });
    } catch {
      // Skip malformed snapshot files
    }
  }

  return infos.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function startServer(): Promise<void> {
  await ensureDbDirectories();

  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // Read entire local-db state + snapshots list
  app.get('/api/local-db', async (_req: Request, res: Response) => {
    try {
      const [db, snapshots] = await Promise.all([readFullDatabase(), listSnapshots()]);
      res.json({
        ok: true,
        hasData: db.hasData,
        folderName: 'local-db',
        folderPath: 'local-db/',
        meta: db.meta,
        data: db.data,
        snapshots,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal membaca folder database lokal.',
      });
    }
  });

  // Save entire state into local-db/*.json
  app.put('/api/local-db', async (req: Request, res: Response) => {
    const payload = validateLocalDbPayload(req.body);
    if (!payload) {
      res.status(400).json({
        ok: false,
        error: 'Payload database tidak valid.',
      });
      return;
    }

    try {
      const meta = await enqueueWrite(() => writeFullDatabase(payload));
      res.json({
        ok: true,
        folderName: 'local-db',
        folderPath: 'local-db/',
        meta,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal menyimpan data ke folder lokal.',
      });
    }
  });

  // List snapshots inside local-db/snapshots/
  app.get('/api/local-db/snapshots', async (_req: Request, res: Response) => {
    try {
      const snapshots = await listSnapshots();
      res.json({ ok: true, snapshots });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal membaca daftar snapshot.',
      });
    }
  });

  // Create a point-in-time snapshot inside local-db/snapshots/
  app.post('/api/local-db/snapshots', async (req: Request, res: Response) => {
    try {
      const bodyObj = isPlainObject(req.body) ? req.body : {};
      const rawLabel = typeof bodyObj.label === 'string' ? bodyObj.label.trim() : '';
      let payload = validateLocalDbPayload(bodyObj.data);

      if (!payload) {
        const current = await readFullDatabase();
        if (!current.hasData || !current.data) {
          res.status(400).json({
            ok: false,
            error: 'Tidak ada data untuk dibuat snapshot.',
          });
          return;
        }
        payload = current.data;
      }

      const labelSlug = rawLabel ? sanitizeLabelSlug(rawLabel) : '';
      const filename = labelSlug
        ? `snapshot-${formatSnapshotSlug()}-${labelSlug}.json`
        : `snapshot-${formatSnapshotSlug()}.json`;

      const safePath = resolveSafeSnapshotPath(filename);
      if (!safePath) {
        res.status(400).json({ ok: false, error: 'Nama file snapshot tidak valid.' });
        return;
      }

      const createdAt = new Date().toISOString();
      const snapshotDoc = {
        app: 'SISPRAK-RUANG-UJIAN',
        formatVersion: 1,
        label: rawLabel || `Snapshot ${new Date().toLocaleString('id-ID')}`,
        createdAt,
        data: payload,
      };

      await enqueueWrite(async () => {
        await atomicWriteJson(safePath, snapshotDoc);
      });

      const snapshots = await listSnapshots();
      res.json({ ok: true, filename, snapshots });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal membuat snapshot folder.',
      });
    }
  });

  // Restore active local-db from a saved snapshot inside local-db/snapshots/
  app.post('/api/local-db/snapshots/:filename/restore', async (req: Request, res: Response) => {
    const filename = typeof req.params.filename === 'string' ? req.params.filename : '';
    const safePath = resolveSafeSnapshotPath(filename);
    if (!safePath) {
      res.status(400).json({ ok: false, error: 'Nama file snapshot tidak valid.' });
      return;
    }

    try {
      const raw = await readJsonIfExists<Record<string, unknown>>(safePath);
      if (!raw) {
        res.status(404).json({ ok: false, error: 'File snapshot tidak ditemukan.' });
        return;
      }

      const dataNode = isPlainObject(raw.data) ? raw.data : raw;
      const payload = validateLocalDbPayload(dataNode);
      if (!payload) {
        res.status(400).json({ ok: false, error: 'Format snapshot rusak atau tidak valid.' });
        return;
      }

      const meta = await enqueueWrite(() => writeFullDatabase(payload));
      res.json({ ok: true, data: payload, meta });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal memulihkan snapshot.',
      });
    }
  });

  // Delete a snapshot inside local-db/snapshots/
  app.delete('/api/local-db/snapshots/:filename', async (req: Request, res: Response) => {
    const filename = typeof req.params.filename === 'string' ? req.params.filename : '';
    const safePath = resolveSafeSnapshotPath(filename);
    if (!safePath) {
      res.status(400).json({ ok: false, error: 'Nama file snapshot tidak valid.' });
      return;
    }

    try {
      await enqueueWrite(async () => {
        await fs.promises.unlink(safePath);
      });
      const snapshots = await listSnapshots();
      res.json({ ok: true, snapshots });
    } catch (err) {
      const nodeErr = err as NodeJS.ErrnoException;
      if (nodeErr && nodeErr.code === 'ENOENT') {
        res.status(404).json({ ok: false, error: 'Snapshot tidak ditemukan.' });
        return;
      }
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal menghapus snapshot.',
      });
    }
  });

  // =========================================================================
  // PUBLIC GOOGLE DRIVE FOLDER & IMAGE PROXY (NO OAUTH NEEDED FOR PUBLIC LINKS)
  // =========================================================================
  const DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{10,120}$/;

  const decodeHtmlEntities = (raw: string): string =>
    raw
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&#x27;/g, "'")
      .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)));

  const inferImageMimeFromName = (name: string): string => {
    const lower = name.toLowerCase();
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.gif')) return 'image/gif';
    if (lower.endsWith('.bmp')) return 'image/bmp';
    return 'image/jpeg';
  };

  app.get('/api/drive/public-folder/:folderId', async (req: Request, res: Response) => {
    const folderId = typeof req.params.folderId === 'string' ? req.params.folderId.trim() : '';
    if (!DRIVE_ID_REGEX.test(folderId)) {
      res.status(400).json({ ok: false, error: 'ID folder Google Drive tidak valid.' });
      return;
    }

    try {
      const targetUrl = `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}#list`;
      const upstream = await fetch(targetUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
        },
        redirect: 'follow',
      });

      if (upstream.url.includes('accounts.google.com') || upstream.status === 401 || upstream.status === 403) {
        res.status(403).json({
          ok: false,
          requiresAuth: true,
          error:
            'Folder Google Drive ini bersifat pribadi/terbatas. Ubah berbagi link menjadi "Siapa saja yang memiliki link" atau hubungkan akun Google Drive Anda.',
        });
        return;
      }

      if (!upstream.ok) {
        res.status(upstream.status).json({
          ok: false,
          error: `Gagal membaca folder publik Google Drive (HTTP ${upstream.status}).`,
        });
        return;
      }

      const html = await upstream.text();
      if (html.includes('accounts.google.com/ServiceLogin') && !html.includes('flip-entry')) {
        res.status(403).json({
          ok: false,
          requiresAuth: true,
          error:
            'Folder Google Drive memerlukan izin akses. Setel folder ke "Siapa saja yang memiliki link" atau klik "Sign in with Google".',
        });
        return;
      }

      const files: { id: string; name: string; mimeType: string }[] = [];
      const seenIds = new Set<string>();

      // Parse flip-entry cards in Google Drive embeddedfolderview
      const entryRegex = /<div[^>]+id="entry-([a-zA-Z0-9_-]{10,})"[^>]*>([\s\S]*?)(?=<div[^>]+id="entry-|<\/body>|$)/g;
      let match: RegExpExecArray | null;
      while ((match = entryRegex.exec(html)) !== null) {
        const fileId = match[1];
        const block = match[2];
        // Skip subfolders
        if (/\/folders\//.test(block)) continue;

        const titleMatch = block.match(/class="flip-entry-title"[^>]*>([\s\S]*?)<\/div>/i);
        const rawName = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, '').trim()) : '';
        if (!rawName || seenIds.has(fileId)) continue;

        const isImageExt = /\.(jpe?g|png|webp|gif|bmp|heic)$/i.test(rawName);
        const hasThumb = /flip-entry-thumb|lh3\.googleusercontent\.com/i.test(block);
        if (isImageExt || hasThumb) {
          seenIds.add(fileId);
          files.push({
            id: fileId,
            name: rawName,
            mimeType: inferImageMimeFromName(rawName),
          });
        }
      }

      // Fallback regex if Google markup structure omits flip-entry id wrapper
      if (files.length === 0) {
        const linkRegex = /href="https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})\/[^"]*"[\s\S]{0,400}?class="flip-entry-title"[^>]*>([^<]+)</g;
        let lm: RegExpExecArray | null;
        while ((lm = linkRegex.exec(html)) !== null) {
          const fileId = lm[1];
          const rawName = decodeHtmlEntities(lm[2].trim());
          if (!rawName || seenIds.has(fileId)) continue;
          if (/\.(jpe?g|png|webp|gif|bmp)$/i.test(rawName)) {
            seenIds.add(fileId);
            files.push({
              id: fileId,
              name: rawName,
              mimeType: inferImageMimeFromName(rawName),
            });
          }
        }
      }

      res.json({ ok: true, files });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal membaca folder publik Google Drive.',
      });
    }
  });

  app.get('/api/drive/public-file/:fileId', async (req: Request, res: Response) => {
    const fileId = typeof req.params.fileId === 'string' ? req.params.fileId.trim() : '';
    if (!DRIVE_ID_REGEX.test(fileId)) {
      res.status(400).json({ ok: false, error: 'ID file Google Drive tidak valid.' });
      return;
    }

    const candidates = [
      `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`,
      `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w800`,
    ];

    try {
      for (const url of candidates) {
        const upstream = await fetch(url, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          },
          redirect: 'follow',
        });

        if (!upstream.ok) continue;
        const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
        if (!contentType.startsWith('image/')) continue;

        const arrayBuf = await upstream.arrayBuffer();
        if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > 10 * 1024 * 1024) continue;

        res.setHeader('Content-Type', contentType.split(';')[0] || 'image/jpeg');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.send(Buffer.from(arrayBuf));
        return;
      }

      res.status(403).json({
        ok: false,
        requiresAuth: true,
        error:
          'File foto Google Drive tidak dapat diunduh langsung (mungkin bersifat pribadi). Pastikan izin berbagi "Siapa saja yang memiliki link" atau login dengan akun Google.',
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal mengunduh file Google Drive.',
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(WORKSPACE_ROOT, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT} (local-db: ${DB_ROOT_DIR})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
