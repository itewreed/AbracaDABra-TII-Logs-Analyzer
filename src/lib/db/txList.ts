// Parser for AbracaDABra's transmitter list (~/.cache/AbracaDABra/TII/dab-tx-list.csv, from FMLIST).
// Columns: id;country;block;ensemblelabel;eid;tii;location;latidec;longidec;height;ant;pol;frequency;erp;dirdeg

// Country -> ECC, the same table AbracaDABra uses (src/tii/txdataloader.cpp) to build the UEID it logs.
const ECC: Record<string, number> = {
  AT: 0xE0, AU: 0xF0, AZ: 0xE3, BE: 0xE0, CH: 0xE1, CZ: 0xE2, DE: 0xE0, DK: 0xE1, ES: 0xE2, FR: 0xE1,
  GB: 0xE1, GI: 0xE1, GR: 0xE1, HR: 0xE3, ID: 0xF2, IE: 0xE3, IR: 0xF1, IT: 0xE0, KR: 0xF1, KW: 0xF2,
  LU: 0xE1, MC: 0xE2, ME: 0xE3, MK: 0xE4, MT: 0xE0, MY: 0xF0, NL: 0xE3, NO: 0xE2, OM: 0xF1, PL: 0xE2,
  QA: 0xF2, RS: 0xE2, SE: 0xE3, SI: 0xE4, SK: 0xE2, TH: 0xF3, TM: 0xE4, TN: 0xE2, TR: 0xE3, UA: 0xE4,
  VA: 0xE2, ZA: 0xD0,
};

export interface TxListEntry {
  fmlistId: number;
  country: string;
  channel: string;
  label: string | null;
  ueid: string;
  main: number;
  sub: number;
  location: string;
  lat: number;
  lon: number;
  altitude: number | null;
  antHeight: number | null;
  polarization: string | null;
  freqKhz: number | null;
  erpKw: number | null;
  directivity: string | null;
}

const utf8 = new TextDecoder('utf-8', { fatal: true });
const latin1 = new TextDecoder('windows-1252');

/** The file mixes UTF-8 with stray Latin-1 bytes, so each line is decoded on its own. */
function* lines(bytes: Uint8Array): Generator<string> {
  let start = bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF ? 3 : 0;
  for (let i = start; i <= bytes.length; i++) {
    if (i === bytes.length || bytes[i] === 0x0A) {
      const chunk = bytes.subarray(start, i);
      let s: string;
      try { s = utf8.decode(chunk); } catch { s = latin1.decode(chunk); }
      yield s.replace(/\r$/, '');
      start = i + 1;
    }
  }
}

const num = (s: string | undefined) => {
  const t = (s ?? '').trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

export function parseTxList(bytes: Uint8Array): { entries: TxListEntry[]; skipped: number } {
  const it = lines(bytes);
  const header = (it.next().value ?? '').split(';').map(h => h.trim().toLowerCase());
  const col = (name: string) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`Transmitter list: column "${name}" missing`);
    return i;
  };
  const c = {
    id: col('id'), country: col('country'), block: col('block'), label: col('ensemblelabel'), eid: col('eid'),
    tii: col('tii'), location: col('location'), lat: col('latidec'), lon: col('longidec'), height: col('height'),
    ant: col('ant'), pol: col('pol'), freq: col('frequency'), erp: col('erp'), dir: col('dirdeg'),
  };

  const entries: TxListEntry[] = [];
  let skipped = 0;
  for (const line of it) {
    if (!line.trim()) continue;
    const f = line.split(/\s*;\s*/);
    const country = (f[c.country] ?? '').toUpperCase();
    const tii = f[c.tii] ?? '';
    const id = num(f[c.id]), lat = num(f[c.lat]), lon = num(f[c.lon]);
    // Same rules as AbracaDABra: entries without a numeric TII code or with unknown country can't be matched
    if (!/^\d+$/.test(tii) || !(country in ECC) || id === null || lat === null || lon === null || !f[c.eid]) {
      skipped++;
      continue;
    }
    const code = parseInt(tii, 10);
    const freqMhz = num(f[c.freq]);
    entries.push({
      fmlistId: id,
      country,
      channel: f[c.block],
      label: f[c.label] || null,
      ueid: ECC[country].toString(16).toUpperCase() + f[c.eid].toUpperCase().padStart(4, '0'),
      main: Math.floor(code / 100),
      sub: code % 100,
      location: f[c.location],
      lat, lon,
      altitude: num(f[c.height]),
      antHeight: num(f[c.ant]),
      polarization: f[c.pol] || null,
      freqKhz: freqMhz === null ? null : Math.round(freqMhz * 1000),
      erpKw: num(f[c.erp]),
      directivity: f[c.dir] || null,
    });
  }
  return { entries, skipped };
}
