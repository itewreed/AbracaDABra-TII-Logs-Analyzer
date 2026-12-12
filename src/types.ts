export interface RawDABRow {
  'Time (UTC)': string;
  Channel: string;
  'Frequency [kHz]': string;
  UEID: string;
  Label: string;
  Services?: string;
  'SNR [dB]': string;
  'RF Level [dBm]'?: string;
  Main: string;
  Sub: string;
  'Level [dB]': string;
  Location: string;
  'Power [kW]': string;
  'Distance [km]': string;
  'Azimuth [deg]': string;
  'Latitude (TX)': string;
  'Longitude (TX)': string;
  'Altitude (TX)': string;
  'Antenna Height (TX)': string;
  'Latitude (RX)': string;
  'Longitude (RX)': string;
  'Altitude (RX)': string;
}

export interface Transmitter {
  label: string;
  channel: string;
  tii: string; // "Main-Sub"
  location: string;
  snr: number;
  level: number;
  power: number;
  distance: number;
  azimuth?: number;
  lat?: number;
  lon?: number;
  altitude?: number;
  antennaHeight?: number;
  isEstimated?: boolean;
}

export interface MultiplexStat {
  label: string;
  channel: string;
  frequency: number; // in kHz format
  eid: string;
  transmitters: Transmitter[];
  bestTransmitter: Transmitter | null;
  maxSnr: number;
}

export interface ScanStats {
  startTime: Date;
  timeZoneStr?: string;
  rxLat?: number;
  rxLon?: number;
  rxAltitude?: number;
  rxLocationName?: string;
  channelCount: number;
  multiplexCount: number;
  globalTransmitterCount: number; // Unique locations
  globalEmissionCount: number; // Unique TII across all mux
  furthestTransmitter: Transmitter | null;
  closestTransmitter: Transmitter | null;
  multiplexes: MultiplexStat[];
}

export interface MobilePointTransmitter {
  tii: string;
  location: string;
  level: number;
  power: number;
  distance: number;
  lat?: number;
  lon?: number;
  altitude?: number;
  antennaHeight?: number;
}

export interface MobilePoint {
  lat: number;
  lon: number;
  altitude?: number;
  snr: number;
  timeMs?: number;
  transmitters: MobilePointTransmitter[]; // All transmitters received at this specific point
}

export interface MobileTransmitterStat {
  tii: string;
  location: string;
  power: number;
  lat?: number;
  lon?: number;
  altitude?: number;
  antennaHeight?: number;
  pointCount: number;
  minLevel: number;
  maxLevel: number;
  minDistance: number;
  maxDistance: number;
}

export interface MobileMultiplexStat {
  label: string;
  channel: string;
  frequency: number;
  eid: string;
  points: MobilePoint[];
  transmitters: MobileTransmitterStat[]; // Summary of all transmitters
  maxSnr: number;
}

export interface MobileScanStats {
  startTime: Date;
  timeZoneStr?: string;
  channelCount: number;
  multiplexCount: number;
  multiplexes: MobileMultiplexStat[];
}
