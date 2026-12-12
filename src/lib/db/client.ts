// Main-thread wrapper around the SQLite worker.
import type { DbInfo, DbRequest, DbResponse, LogImportResult, StoredLog, TxListImportResult } from './protocol';
import type { RawDABRow } from '../../types';

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();

function call<T>(req: DbRequest, transfer: Transferable[] = []): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL('./dbWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (ev: MessageEvent<DbResponse>) => {
      const p = pending.get(ev.data.id);
      if (!p) return;
      pending.delete(ev.data.id);
      const res = ev.data as any;
      if (res.ok) p.resolve(res.result); else p.reject(new Error(res.error));
    };
    worker.onerror = (ev) => {
      for (const p of pending.values()) p.reject(new Error(ev.message || 'Database worker failed'));
      pending.clear();
    };
  }
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker!.postMessage({ id, req }, transfer);
  });
}

export async function sha256Hex(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

export const db = {
  info: () => call<DbInfo>({ op: 'info' }),
  listLogs: () => call<StoredLog[]>({ op: 'listLogs' }),
  loadLogs: (ids: number[]) => call<RawDABRow[]>({ op: 'loadLogs', ids }),
  deleteLogs: (ids: number[]) => call<void>({ op: 'deleteLogs', ids }),
  exportDb: () => call<Uint8Array>({ op: 'exportDb' }),

  importLog: (filename: string, sha256: string, rows: RawDABRow[]) => {
    const timeKey = Object.keys(rows[0] ?? {}).find(k => k.startsWith('Time')) ?? 'Time (UTC)';
    const timeZone = timeKey.match(/^Time \((.+)\)$/)?.[1] ?? 'UTC';
    const hasCoords = rows.some(r => (r['Latitude (RX)'] ?? '').trim() !== '');
    return call<LogImportResult>({ op: 'importLog', filename, sha256, timeZone, hasCoords, rows });
  },

  importTxList: async (file: File) => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const sha256 = await sha256Hex(bytes);
    const fileTime = file.lastModified ? new Date(file.lastModified).toISOString() : null;
    return call<TxListImportResult>({ op: 'importTxList', bytes, sha256, fileTime }, [bytes.buffer]);
  },

  importDb: async (file: File) => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    return call<void>({ op: 'importDb', bytes }, [bytes.buffer]);
  },
};
