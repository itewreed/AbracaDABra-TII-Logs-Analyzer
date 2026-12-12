/// <reference lib="webworker" />
// Runs SQLite (WASM) in a worker. Storage: OPFS "SAH pool" VFS, which needs no COOP/COEP headers
// and therefore works on GitHub Pages. Falls back to an in-memory DB where OPFS is unavailable.
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { SCHEMA_SQL, SCHEMA_VERSION } from './schema';
import { parseTxList } from './txList';
import type { DbInfo, DbRequest, DbResponse, LogImportResult, StoredLog, TxListImportResult } from './protocol';
import type { RawDABRow } from '../../types';

const DB_PATH = '/tii-logs.sqlite3';
type Sqlite3 = Awaited<ReturnType<typeof sqlite3InitModule>>;
type DB = InstanceType<Sqlite3['oo1']['DB']>;

let sqlite3: Sqlite3;
let pool: any = null;   // OPFS SAH pool utility, null when running in memory
let db: DB;

const now = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
const num = (v: unknown): number | null => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  if (!s) return null;
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const int = (v: unknown): number | null => { const n = num(v); return n === null ? null : Math.trunc(n); };
const str = (v: unknown): string => (v === undefined || v === null ? '' : String(v).trim());

function openDb() {
  db = pool ? new pool.OpfsSAHPoolDb(DB_PATH) : new sqlite3.oo1.DB(':memory:', 'c');
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  const v = db.selectValue('PRAGMA user_version') as number;
  if (v === 0) {
    db.exec(SCHEMA_SQL);
    db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  } else if (v > SCHEMA_VERSION) {
    throw new Error(`Database schema v${v} is newer than this app (v${SCHEMA_VERSION})`);
  }
}

const ready = (async () => {
  sqlite3 = await sqlite3InitModule();
  try {
    pool = await (sqlite3 as any).installOpfsSAHPoolVfs({ name: 'tii-logs' });
  } catch (e) {
    console.warn('OPFS unavailable, using a non-persistent in-memory database:', e);
    pool = null;
  }
  openDb();
})();

// ---------- helpers ----------
function ensembleId(ueid: string, channel: string, freq: number | null, label: string | null, country: string | null): number {
  return db.selectValue(
    `INSERT INTO ensemble(ueid, channel, freq_khz, label, country) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(ueid, channel) DO UPDATE SET
       freq_khz = coalesce(ensemble.freq_khz, excluded.freq_khz),
       label = coalesce(ensemble.label, excluded.label),
       country = coalesce(ensemble.country, excluded.country)
     RETURNING id`, [ueid, channel, freq, label, country]) as number;
}

function siteId(country: string, name: string, lat: number, lon: number, alt: number | null): number {
  return db.selectValue(
    `INSERT INTO site(country, name, lat, lon, altitude_m) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(country, name, lat, lon) DO UPDATE SET altitude_m = coalesce(excluded.altitude_m, site.altitude_m)
     RETURNING id`, [country, name, lat, lon, alt]) as number;
}

/** Find the FMLIST transmitter for a TII code; the logged location name breaks ties. */
function findFmlistTx(ensemble: number, main: number, sub: number, location: string): number | null {
  const rows = db.selectArrays(
    `SELECT t.id, s.name FROM transmitter t JOIN site s ON s.id = t.site_id
     WHERE t.source = 'fmlist' AND t.ensemble_id = ? AND t.tii_main = ? AND t.tii_sub = ?`,
    [ensemble, main, sub]) as [number, string][];
  if (rows.length === 0) return null;
  if (rows.length === 1) return rows[0][0];
  return (rows.find(r => r[1] === location) ?? rows[0])[0];
}

// ---------- operations ----------
function info(): DbInfo {
  const tx = db.selectObject('SELECT imported_at, file_mtime FROM tx_list_import ORDER BY id DESC LIMIT 1') as any;
  return {
    persistent: pool !== null,
    txListImportedAt: tx?.imported_at ?? null,
    txListFileTime: tx?.file_mtime ?? null,
    txListCount: db.selectValue(`SELECT count(*) FROM transmitter WHERE source = 'fmlist'`) as number,
    logCount: db.selectValue('SELECT count(*) FROM log_file') as number,
  };
}

function importLog(req: Extract<DbRequest, { op: 'importLog' }>): LogImportResult {
  const res: LogImportResult = { filename: req.filename, status: 'imported', rows: 0, matched: 0, unmatched: 0 };
  if (db.selectValue('SELECT 1 FROM log_file WHERE sha256 = ?', [req.sha256])) return { ...res, status: 'duplicate' };

  db.transaction(() => {
    const times = req.rows.map(r => str(r['Time (UTC)'] ?? Object.entries(r).find(([k]) => k.startsWith('Time'))?.[1]))
      .filter(Boolean).sort();
    const fileId = db.selectValue(
      `INSERT INTO log_file(filename, sha256, imported_at, time_zone, has_coords, row_count, first_time, last_time)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [req.filename, req.sha256, now(), req.timeZone, req.hasCoords ? 1 : 0, req.rows.length, times[0] ?? null, times.at(-1) ?? null]) as number;

    const ensCache = new Map<string, number>();
    const insMeas = db.prepare(
      `INSERT INTO measurement(log_file_id, time, ensemble_id, label, num_services, snr_db, rf_level_dbm, rx_lat, rx_lon, rx_alt_m)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(log_file_id, time, ensemble_id) DO UPDATE SET label = measurement.label RETURNING id`);
    const insDet = db.prepare(
      `INSERT INTO tii_detection(measurement_id, tii_main, tii_sub, level_db, transmitter_id, distance_km, azimuth_deg, logged_location, logged_power_kw)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`);
    try {
      for (const r of req.rows) {
        const time = str(Object.entries(r).find(([k]) => k.startsWith('Time'))?.[1]);
        const channel = str(r.Channel);
        const ueid = str(r.UEID).toUpperCase();
        if (!time || !channel || !ueid) continue;
        res.rows++;

        const ek = `${ueid}|${channel}`;
        let ens = ensCache.get(ek);
        if (ens === undefined) {
          ens = ensembleId(ueid, channel, int(r['Frequency [kHz]']), str(r.Label) || null, null);
          ensCache.set(ek, ens);
        }

        insMeas.bind([fileId, time, ens, str(r.Label) || null, int(r.Services), num(r['SNR [dB]']), num(r['RF Level [dBm]']),
          num(r['Latitude (RX)']), num(r['Longitude (RX)']), num(r['Altitude (RX)'])]);
        insMeas.step();
        const measId = insMeas.get(0) as number;
        insMeas.reset(true);

        const main = int(r.Main), sub = int(r.Sub);
        if (main === null || sub === null) continue;   // ensemble received, no TII decoded

        const location = str(r.Location);
        let tx = findFmlistTx(ens, main, sub, location);
        if (tx === null) {
          const lat = num(r['Latitude (TX)']), lon = num(r['Longitude (TX)']);
          if (location && lat !== null && lon !== null) {
            // Known to the logger but not (yet) in our transmitter list: keep it as a log-derived transmitter
            const site = siteId('', location, lat, lon, num(r['Altitude (TX)']));
            tx = db.selectValue(
              `INSERT INTO transmitter(source, site_id, ensemble_id, tii_main, tii_sub, ant_height_m, erp_kw)
               VALUES ('log', ?, ?, ?, ?, ?, ?)
               ON CONFLICT(ensemble_id, tii_main, tii_sub, site_id) WHERE source = 'log' DO UPDATE SET erp_kw = excluded.erp_kw
               RETURNING id`, [site, ens, main, sub, num(r['Antenna Height (TX)']), num(r['Power [kW]'])]) as number;
          }
        }
        if (tx === null) res.unmatched++; else res.matched++;
        insDet.bind([measId, main, sub, num(r['Level [dB]']), tx, num(r['Distance [km]']), num(r['Azimuth [deg]']),
          location || null, num(r['Power [kW]'])]);
        insDet.stepReset();
      }
    } finally {
      insMeas.finalize();
      insDet.finalize();
    }
  });
  return res;
}

function importTxList(req: Extract<DbRequest, { op: 'importTxList' }>): TxListImportResult {
  if (db.selectValue('SELECT 1 FROM tx_list_import WHERE sha256 = ?', [req.sha256])) {
    return { status: 'duplicate', transmitters: 0, skipped: 0, relinked: 0 };
  }
  const { entries, skipped } = parseTxList(req.bytes);
  let relinked = 0;
  db.transaction(() => {
    const imp = db.selectValue(
      'INSERT INTO tx_list_import(file_mtime, imported_at, sha256, row_count) VALUES (?, ?, ?, ?) RETURNING id',
      [req.fileTime, now(), req.sha256, entries.length]) as number;
    const ensCache = new Map<string, number>();
    const upsert = db.prepare(
      `INSERT INTO transmitter(source, fmlist_id, site_id, ensemble_id, tii_main, tii_sub, ant_height_m, polarization, erp_kw, directivity,
                               first_seen_import, last_seen_import)
       VALUES ('fmlist', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(fmlist_id) DO UPDATE SET site_id = excluded.site_id, ensemble_id = excluded.ensemble_id,
         tii_main = excluded.tii_main, tii_sub = excluded.tii_sub, ant_height_m = excluded.ant_height_m,
         polarization = excluded.polarization, erp_kw = excluded.erp_kw, directivity = excluded.directivity,
         last_seen_import = excluded.last_seen_import`);
    try {
      for (const e of entries) {
        const ek = `${e.ueid}|${e.channel}`;
        let ens = ensCache.get(ek);
        if (ens === undefined) {
          ens = ensembleId(e.ueid, e.channel, e.freqKhz, e.label, e.country);
          ensCache.set(ek, ens);
        }
        const site = siteId(e.country, e.location, e.lat, e.lon, e.altitude);
        upsert.bind([e.fmlistId, site, ens, e.main, e.sub, e.antHeight, e.polarization, e.erpKw, e.directivity, imp, imp]);
        upsert.stepReset();
      }
    } finally {
      upsert.finalize();
    }

    // Detections that were stored before this list knew their transmitter: link them now.
    const pending = db.selectObjects(
      `SELECT d.id, m.ensemble_id, d.tii_main, d.tii_sub, coalesce(s.name, d.logged_location, '') AS location
       FROM tii_detection d JOIN measurement m ON m.id = d.measurement_id
       LEFT JOIN transmitter t ON t.id = d.transmitter_id LEFT JOIN site s ON s.id = t.site_id
       WHERE d.transmitter_id IS NULL OR t.source = 'log'`) as any[];
    for (const p of pending) {
      const tx = findFmlistTx(p.ensemble_id, p.tii_main, p.tii_sub, p.location);
      if (tx !== null) {
        db.exec({ sql: 'UPDATE tii_detection SET transmitter_id = ? WHERE id = ?', bind: [tx, p.id] });
        relinked++;
      }
    }
    db.exec(`DELETE FROM transmitter WHERE source = 'log' AND id NOT IN (SELECT transmitter_id FROM tii_detection WHERE transmitter_id IS NOT NULL)`);
  });
  return { status: 'imported', transmitters: entries.length, skipped, relinked };
}

function listLogs(): StoredLog[] {
  return (db.selectObjects(
    `SELECT f.id, f.filename, f.imported_at, f.time_zone, f.first_time, f.last_time, f.row_count,
            count(d.id) AS detections, count(d.transmitter_id) AS matched
     FROM log_file f LEFT JOIN measurement m ON m.log_file_id = f.id LEFT JOIN tii_detection d ON d.measurement_id = m.id
     GROUP BY f.id ORDER BY f.first_time DESC, f.id DESC`) as any[]).map(r => ({
    id: r.id, filename: r.filename, importedAt: r.imported_at, timeZone: r.time_zone, firstTime: r.first_time,
    lastTime: r.last_time, rowCount: r.row_count, detections: r.detections, matched: r.matched,
  }));
}

const fmt = (v: unknown, digits?: number) =>
  v === null || v === undefined ? '' : (digits === undefined ? String(v) : Number(v).toFixed(digits));

/** Rebuild rows with the same canonical keys the CSV parser produces, so the analysis code is unchanged. */
function loadLogs(ids: number[]): RawDABRow[] {
  if (ids.length === 0) return [];
  const rows = db.selectObjects(
    `SELECT * FROM reception_flat WHERE log_file_id IN (${ids.map(() => '?').join(',')}) ORDER BY time, channel, tii_main, tii_sub`,
    ids) as any[];
  return rows.map(r => ({
    [`Time (${r.time_zone})`]: r.time,
    Channel: r.channel,
    'Frequency [kHz]': fmt(r.freq_khz),
    UEID: r.ueid,
    Label: r.label ?? '',
    Services: fmt(r.num_services),
    'SNR [dB]': fmt(r.snr_db),
    'RF Level [dBm]': fmt(r.rf_level_dbm),
    Main: fmt(r.tii_main),
    Sub: fmt(r.tii_sub),
    'Level [dB]': fmt(r.level_db, 1),
    Location: r.location ?? '',
    'Power [kW]': fmt(r.erp_kw),
    'Distance [km]': fmt(r.distance_km),
    'Azimuth [deg]': fmt(r.azimuth_deg),
    'Latitude (TX)': fmt(r.tx_lat),
    'Longitude (TX)': fmt(r.tx_lon),
    'Altitude (TX)': fmt(r.tx_alt_m),
    'Antenna Height (TX)': fmt(r.ant_height_m),
    'Latitude (RX)': fmt(r.rx_lat),
    'Longitude (RX)': fmt(r.rx_lon),
    'Altitude (RX)': fmt(r.rx_alt_m),
  }) as unknown as RawDABRow);
}

function deleteLogs(ids: number[]) {
  db.transaction(() => {
    for (const id of ids) db.exec({ sql: 'DELETE FROM log_file WHERE id = ?', bind: [id] });
    db.exec(`DELETE FROM transmitter WHERE source = 'log' AND id NOT IN (SELECT transmitter_id FROM tii_detection WHERE transmitter_id IS NOT NULL)`);
  });
}

function exportDb(): Uint8Array {
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  return pool ? pool.exportFile(DB_PATH) : sqlite3.capi.sqlite3_js_db_export(db.pointer!);
}

async function importDb(bytes: Uint8Array) {
  const header = new TextDecoder().decode(bytes.subarray(0, 15));
  if (header !== 'SQLite format 3') throw new Error('Not an SQLite database file');
  if (!pool) throw new Error('Replacing the database needs persistent browser storage (OPFS)');
  db.close();
  try {
    await pool.importDb(DB_PATH, bytes);
  } finally {
    openDb();   // also validates the schema version of the imported file
  }
}

async function handle(req: DbRequest): Promise<unknown> {
  await ready;
  switch (req.op) {
    case 'info': return info();
    case 'importLog': return importLog(req);
    case 'importTxList': return importTxList(req);
    case 'listLogs': return listLogs();
    case 'loadLogs': return loadLogs(req.ids);
    case 'deleteLogs': return deleteLogs(req.ids);
    case 'exportDb': return exportDb();
    case 'importDb': return importDb(req.bytes);
  }
}

// Requests are handled one at a time so transactions never interleave.
let queue: Promise<unknown> = Promise.resolve();
self.onmessage = (ev: MessageEvent<{ id: number; req: DbRequest }>) => {
  const { id, req } = ev.data;
  queue = queue.then(() => handle(req)).then(
    result => {
      const transfer = result instanceof Uint8Array ? [result.buffer] : [];
      (self as any).postMessage({ id, ok: true, result } satisfies DbResponse, transfer);
    },
    err => (self as any).postMessage({ id, ok: false, error: String(err?.message ?? err) } satisfies DbResponse),
  );
};
