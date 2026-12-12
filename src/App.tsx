import { useEffect, useState } from 'react';
import { FileUpload, ParsedFile } from './components/FileUpload';
import { DatabasePanel } from './components/DatabasePanel';
import { db, sha256Hex } from './lib/db/client';
import { Dashboard } from './components/Dashboard';
import { MobileDashboard } from './components/MobileDashboard';
import { ScanTypeModal } from './components/ScanTypeModal';
import { parseDABData, parseMobileDABData, enrichWithAltitudes } from './lib/parser';
import { RawDABRow, ScanStats, MobileScanStats } from './types';
import { useAppContext } from './contexts/AppContext';
import { Moon, Sun, Languages, Info, X } from 'lucide-react';

export default function App() {
  const [stats, setStats] = useState<ScanStats | null>(null);
  const [mobileStats, setMobileStats] = useState<MobileScanStats | null>(null);
  const [rawData, setRawData] = useState<RawDABRow[] | null>(null);
  const [fileCount, setFileCount] = useState<number>(1);
  const [showTypeModal, setShowTypeModal] = useState(false);
  const { theme, toggleTheme, language, toggleLanguage, t } = useAppContext();
  const [saveLogs, setSaveLogs] = useState<boolean>(() => localStorage.getItem('saveLogsToDb') !== 'false');
  const [dbRefreshKey, setDbRefreshKey] = useState(0);
  const [dbNotice, setDbNotice] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    localStorage.setItem('saveLogsToDb', String(saveLogs));
  }, [saveLogs]);

  useEffect(() => {
    if (!dbNotice) return;
    const timer = setTimeout(() => setDbNotice(null), 8000);
    return () => clearTimeout(timer);
  }, [dbNotice]);

  const saveToDatabase = async (files: ParsedFile[]) => {
    try {
      let saved = 0, duplicates = 0;
      for (const { file, rows } of files) {
        if (rows.length === 0) continue;
        const sha256 = await sha256Hex(await file.arrayBuffer());
        const result = await db.importLog(file.name, sha256, rows);
        if (result.status === 'duplicate') duplicates++; else saved++;
      }
      const parts = [];
      if (saved) parts.push(`${saved} ${t('dbSaved')}`);
      if (duplicates) parts.push(`${duplicates} ${t('dbDuplicates')}`);
      if (parts.length) setDbNotice({ text: parts.join(', ') });
    } catch (e: any) {
      setDbNotice({ text: `${t('dbError')} ${e.message}`, error: true });
    } finally {
      setDbRefreshKey(k => k + 1);
    }
  };

  const handleDataParsed = (data: RawDABRow[], count: number, files?: ParsedFile[]) => {
    setRawData(data);
    setFileCount(count);
    setShowTypeModal(true);
    if (saveLogs && files) saveToDatabase(files);
  };

  const handleScanTypeSelect = (type: 'fixed' | 'mobile') => {
    setShowTypeModal(false);
    if (!rawData) return;
    
    if (type === 'fixed') {
      const parsedStats = parseDABData(rawData);
      if (parsedStats) {
        setStats(parsedStats);
        enrichWithAltitudes(parsedStats, false).then(() => {
          setStats({ ...parsedStats });
        });
      }
    } else {
      const parsedMobileStats = parseMobileDABData(rawData);
      if (parsedMobileStats) {
        setMobileStats(parsedMobileStats);
        enrichWithAltitudes(parsedMobileStats, true).then(() => {
          setMobileStats({ ...parsedMobileStats });
        });
      }
    }
  };

  const handleModalClose = () => {
    setShowTypeModal(false);
    setRawData(null);
  };

  const handleReset = () => {
    setStats(null);
    setMobileStats(null);
    setRawData(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#2B2D31] font-sans text-slate-900 dark:text-slate-100 selection:bg-blue-100 dark:selection:bg-blue-900 selection:text-blue-900 dark:selection:text-blue-100 transition-colors">
      <header className="bg-white dark:bg-[#1E1F22] border-b border-slate-200 dark:border-slate-800/80 sticky top-0 z-[9999] shadow-sm transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
           <div className="flex items-center gap-2">
             <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-md">
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/></svg>
             </div>
             <span className="text-xl font-bold tracking-tight text-slate-800 dark:text-slate-100">{t('appTitle')}</span>
           </div>
           
           <div className="flex items-center gap-4">
             <button 
               onClick={toggleLanguage}
               className="flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
             >
               <Languages className="w-5 h-5" />
               <span className="hidden sm:inline">
                 <span className={language === 'en' ? 'font-bold text-slate-900 dark:text-white' : ''}>English</span>
                 <span className="mx-1 text-slate-400">/</span>
                 <span className={language === 'fr' ? 'font-bold text-slate-900 dark:text-white' : ''}>Français</span>
               </span>
             </button>
             
             <button 
               onClick={toggleTheme}
               className="p-2 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full transition-colors"
               title={theme === 'light' ? t('darkMode') : t('lightMode')}
             >
               {theme === 'light' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
             </button>
             
             <a
               href="https://github.com/LucasGallone/AbracaDABra-TII-Logs-Analyzer/wiki"
               target="_blank"
               rel="noopener noreferrer"
               className="p-2 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full transition-colors"
               title={t('githubDocTooltip')}
             >
               <Info className="w-5 h-5" />
             </a>
           </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col justify-center min-h-[calc(100vh-4rem)]">
        {!stats && !mobileStats ? (
          <>
            <FileUpload onDataParsed={handleDataParsed} />
            <DatabasePanel
              saveLogs={saveLogs}
              onSaveLogsChange={setSaveLogs}
              refreshKey={dbRefreshKey}
              onAnalyze={(rows, count) => handleDataParsed(rows, count)}
            />
          </>
        ) : stats ? (
          <Dashboard stats={stats} onReset={handleReset} onUpdateStats={setStats} fileCount={fileCount} rawData={rawData || []} />
        ) : mobileStats ? (
          <MobileDashboard stats={mobileStats} onReset={handleReset} fileCount={fileCount} rawData={rawData || []} />
        ) : null}
      </main>

      {dbNotice && (
        <div
          role="status"
          className={`fixed bottom-4 right-4 z-[10000] max-w-sm flex items-start gap-3 p-4 rounded-xl shadow-lg text-sm border ${dbNotice.error ? 'bg-red-50 dark:bg-red-950 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300' : 'bg-white dark:bg-[#1E1F22] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}
        >
          <span className="flex-1">{dbNotice.text}</span>
          <button onClick={() => setDbNotice(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <ScanTypeModal 
        isOpen={showTypeModal} 
        fileCount={fileCount}
        onSelect={handleScanTypeSelect} 
        onClose={handleModalClose} 
      />
    </div>
  );
}