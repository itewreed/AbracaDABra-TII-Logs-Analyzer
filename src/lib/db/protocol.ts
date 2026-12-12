import { RawDABRow } from '../../types';

export interface StoredLog {
  id: number;
  filename: string;
  importedAt: string;
  timeZone: string;
  firstTime: string | null;
  lastTime: string | null;
  rowCount: number;
  detections: number;
  matched: number;
}

export interface DbInfo {
  persistent: boolean;           // false = in-memory fallback (OPFS unavailable)
  txListImportedAt: string | null;
  txListFileTime: string | null;
  txListCount: number;
  logCount: number;
}

export interface LogImportResult {
  filename: string;
  status: 'imported' | 'duplicate';
  rows: number;
  matched: number;
  unmatched: number;
}

export interface TxListImportResult {
  status: 'imported' | 'duplicate';
  transmitters: number;
  skipped: number;
  relinked: number;
}

export type DbRequest =
  | { op: 'info' }
  | { op: 'importLog'; filename: string; sha256: string; timeZone: string; hasCoords: boolean; rows: RawDABRow[] }
  | { op: 'importTxList'; bytes: Uint8Array; sha256: string; fileTime: string | null }
  | { op: 'listLogs' }
  | { op: 'loadLogs'; ids: number[] }
  | { op: 'deleteLogs'; ids: number[] }
  | { op: 'exportDb' }
  | { op: 'importDb'; bytes: Uint8Array };

export type DbResponse = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: string };
