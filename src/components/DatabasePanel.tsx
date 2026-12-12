import { Database, Download, Play, RadioTower, Trash2, Upload } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAppContext } from '../contexts/AppContext';
import { db } from '../lib/db/client';
import type { DbInfo, StoredLog } from '../lib/db/protocol';
import { RawDABRow } from '../types';

interface DatabasePanelProps {
  saveLogs: boolean;
  onSaveLogsChange: (value: boolean) => void;
  refreshKey: number;
  onAnalyze: (rows: RawDABRow[], fileCount: number) => void;
}

const btn =
  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
const btnPrimary = `${btn} bg-blue-600 hover:bg-blue-700 text-white shadow-sm`;
const btnSecondary = `${btn} bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200`;

const day = (iso: string | null) => (iso ? iso.slice(0, 10) : '–');
const period = (log: StoredLog) => {
  if (!log.firstTime) return '–';
  const end = log.lastTime && log.lastTime.slice(0, 10) !== log.firstTime.slice(0, 10) ? ` → ${log.lastTime.slice(0, 16)}` : ` → ${log.lastTime?.slice(11, 16) ?? ''}`;
  return `${log.firstTime.slice(0, 16)}${end} (${log.timeZone})`;
};

export function DatabasePanel({ saveLogs, onSaveLogsChange, refreshKey, onAnalyze }: DatabasePanelProps) {
  const { t } = useAppContext();
  const [info, setInfo] = useState<DbInfo | null>(null);
  const [logs, setLogs] = useState<StoredLog[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const txInput = useRef<HTMLInputElement>(null);
  const dbInput = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    try {
      const [i, l] = await Promise.all([db.info(), db.listLogs()]);
      setInfo(i);
      setLogs(l);
      setLoaded(true);
      setSelected(prev => new Set([...prev].filter(id => l.some(x => x.id === id))));
    } catch (e: any) {
      setMessage({ text: `${t('dbError')} ${e.message}`, error: true });
    }
  }, [t]);

  useEffect(() => { refresh(); }, [refresh, refreshKey]);

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    setMessage(null);
    try {
      const text = await fn();
      if (text) setMessage({ text });
    } catch (e: any) {
      setMessage({ text: `${t('dbError')} ${e.message}`, error: true });
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const importTxList = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    run(async () => {
      const r = await db.importTxList(file);
      if (r.status === 'duplicate') return t('dbTxDuplicate');
      return `${r.transmitters} ${t('dbTxImported')}, ${r.relinked} ${t('dbTxRelinked')}.`;
    });
  };

  const analyze = () =>
    run(async () => {
      const ids = [...selected];
      const rows = await db.loadLogs(ids);
      onAnalyze(rows, ids.length);
    });

  const remove = () => {
    if (!window.confirm(t('dbConfirmDelete'))) return;
    run(async () => { await db.deleteLogs([...selected]); });
  };

  const exportDb = () =>
    run(async () => {
      const bytes = await db.exportDb();
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/vnd.sqlite3' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `tii-logs-${new Date().toISOString().slice(0, 10)}.sqlite3`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

  const importDb = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !window.confirm(t('dbConfirmImportDb'))) return;
    run(async () => { await db.importDb(file); });
  };

  const toggle = (id: number) =>
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  const allSelected = logs.length > 0 && selected.size === logs.length;

  return (
    <section className="w-full max-w-2xl mx-auto px-8 pb-12">
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-6 text-sm text-slate-700 dark:text-slate-200">
        <h3 className="flex items-center gap-2 text-lg font-semibold mb-4">
          <Database className="w-5 h-5 text-blue-600 dark:text-blue-400" /> {t('dbTitle')}
          {(busy || !loaded) && <span className="ml-auto text-xs font-normal text-slate-500">{t('dbBusy')}</span>}
        </h3>

        {info && !info.persistent && (
          <p className="mb-4 p-3 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300">{t('dbNotPersistent')}</p>
        )}

        <div className="flex flex-wrap items-center gap-3 mb-1">
          <RadioTower className="w-4 h-4 text-slate-400" />
          <span>
            {t('dbTxList')}{' '}
            {!info
              ? '…'
              : info.txListCount > 0
                ? `${info.txListCount} ${t('dbTxListCount')} ${day(info.txListFileTime)}`
                : t('dbTxListNone')}
          </span>
          <button className={`${btnSecondary} ml-auto`} disabled={busy} onClick={() => txInput.current?.click()}>
            <Upload className="w-4 h-4" /> {t('dbImportTxList')}
          </button>
          <input ref={txInput} type="file" accept=".csv,text/csv" className="hidden" onChange={importTxList} />
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 ml-7">{t('dbTxListHint')}</p>

        <label className="flex items-center gap-2 mb-4 cursor-pointer select-none">
          <input type="checkbox" checked={saveLogs} onChange={e => onSaveLogsChange(e.target.checked)} className="w-4 h-4 accent-blue-600" />
          {t('dbSaveLogs')}
        </label>

        {!loaded ? null : logs.length === 0 ? (
          <p className="text-slate-500 dark:text-slate-400 mb-4">{t('dbNoLogs')}</p>
        ) : (
          <div className="overflow-x-auto mb-4 border border-slate-200 dark:border-slate-700 rounded-lg">
            <table className="w-full text-left">
              <thead className="bg-slate-50 dark:bg-slate-900/40 text-xs uppercase text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="p-2 w-8">
                    <input
                      type="checkbox"
                      className="accent-blue-600"
                      checked={allSelected}
                      onChange={() => setSelected(allSelected ? new Set() : new Set(logs.map(l => l.id)))}
                    />
                  </th>
                  <th className="p-2">{t('dbColFile')}</th>
                  <th className="p-2">{t('dbColPeriod')}</th>
                  <th className="p-2 text-right">{t('dbColRows')}</th>
                  <th className="p-2 text-right">{t('dbColMatched')}</th>
                </tr>
              </thead>
              <tbody>
                {logs.map(log => (
                  <tr
                    key={log.id}
                    onClick={() => toggle(log.id)}
                    className="border-t border-slate-100 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/50"
                  >
                    <td className="p-2">
                      <input type="checkbox" className="accent-blue-600" checked={selected.has(log.id)} onChange={() => toggle(log.id)} onClick={e => e.stopPropagation()} />
                    </td>
                    <td className="p-2 break-all">{log.filename}</td>
                    <td className="p-2 whitespace-nowrap">{period(log)}</td>
                    <td className="p-2 text-right tabular-nums">{log.rowCount}</td>
                    <td className="p-2 text-right tabular-nums">{log.matched} / {log.detections}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button className={btnPrimary} disabled={busy || selected.size === 0} onClick={analyze}>
            <Play className="w-4 h-4" /> {t('dbAnalyzeSelected')}
          </button>
          <button className={btnSecondary} disabled={busy || selected.size === 0} onClick={remove}>
            <Trash2 className="w-4 h-4" /> {t('dbDeleteSelected')}
          </button>
          <span className="flex-1" />
          <button className={btnSecondary} disabled={busy} onClick={exportDb}>
            <Download className="w-4 h-4" /> {t('dbExport')}
          </button>
          <button className={btnSecondary} disabled={busy || (info !== null && !info.persistent)} onClick={() => dbInput.current?.click()}>
            <Upload className="w-4 h-4" /> {t('dbImportDb')}
          </button>
          <input ref={dbInput} type="file" accept=".sqlite3,.sqlite,.db" className="hidden" onChange={importDb} />
        </div>

        {message && (
          <p className={`mt-4 p-3 rounded-lg ${message.error ? 'bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-400' : 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'}`}>
            {message.text}
          </p>
        )}
      </div>
    </section>
  );
}
