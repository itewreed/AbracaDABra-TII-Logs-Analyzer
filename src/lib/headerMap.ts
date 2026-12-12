export const transformColumnHeader = (header: string, index?: number): string => {
  const lowerH = header.trim().toLowerCase();

  // Time column logic
  if (
    index === 0 ||
    lowerH.startsWith('time') || 
    lowerH.startsWith('čas') || 
    lowerH.startsWith('zeit') || 
    lowerH.startsWith('data\\ora') || 
    lowerH.startsWith('czas') ||
    lowerH.startsWith('heure')
  ) {
    const tzMatch = header.match(/\((.+?)\)/);
    if (tzMatch) {
      return `Time (${tzMatch[1]})`;
    }
    return 'Time (UTC)';
  }

  // Pre-defined mapping
  const headerMap: Record<string, string> = {
    'kanál': 'Channel',
    'kanal': 'Channel',
    'canale': 'Channel',
    'kanał': 'Channel',
    'canal': 'Channel',
    'channel': 'Channel',

    'frekvence [khz]': 'Frequency [kHz]',
    'frequenz [khz]': 'Frequency [kHz]',
    'frequenza [khz]': 'Frequency [kHz]',
    'częstotliwość [khz]': 'Frequency [kHz]',
    'fréquence [khz]': 'Frequency [kHz]',
    'frequency [khz]': 'Frequency [kHz]',

    'ueid': 'UEID',
    'identyfikator ue': 'UEID',

    'název': 'Label',
    'label': 'Label',
    'mux': 'Label',
    'etykieta': 'Label',
    'nom': 'Label',

    'snr [db]': 'SNR [dB]',

    'services': 'Services',
    'dienste': 'Services',
    'stanice': 'Services',
    'canali': 'Services',
    'emittenti': 'Services',
    'usługi': 'Services',

    'rf level [dbm]': 'RF Level [dBm]',
    'hf pegel [dbm]': 'RF Level [dBm]',
    'niveau rf [dbm]': 'RF Level [dBm]',
    'livello rf [dbm]': 'RF Level [dBm]',
    'úroveň signálu [dbm]': 'RF Level [dBm]',

    'main': 'Main',
    'stazione': 'Main',
    'główny': 'Main',
    'principal': 'Main',

    'sub': 'Sub',
    'sottostazione': 'Sub',
    'pod': 'Sub',
    'sous': 'Sub',
    'secondaire': 'Sub',

    'úroveň [db]': 'Level [dB]',
    'feldstärke [db]': 'Level [dB]',
    'livello [db]': 'Level [dB]',
    'poziom [db]': 'Level [dB]',
    'niveau [db]': 'Level [dB]',
    'level [db]': 'Level [dB]',

    'umístění': 'Location',
    'standort': 'Location',
    'postazione': 'Location',
    'lokalizacja': 'Location',
    'emplacement': 'Location',
    'localisation': 'Location',
    'location': 'Location',

    'výkon [kw]': 'Power [kW]',
    'leistung [kw]': 'Power [kW]',
    'potenza [kw]': 'Power [kW]',
    'moc [kw]': 'Power [kW]',
    'puissance [kw]': 'Power [kW]',
    'power [kw]': 'Power [kW]',

    'vzdálenost [km]': 'Distance [km]',
    'entfernung [km]': 'Distance [km]',
    'distanza [km]': 'Distance [km]',
    'dystans [km]': 'Distance [km]',
    'distance [km]': 'Distance [km]',

    'azimut [°]': 'Azimuth [deg]',
    'azimut [deg]': 'Azimuth [deg]',
    'azimuth [deg]': 'Azimuth [deg]',
    'azymut [st.]': 'Azimuth [deg]',
    
    'zem. šířka (tx)': 'Latitude (TX)',
    'breitenkreis (tx)': 'Latitude (TX)',
    'latitudine (tx)': 'Latitude (TX)',
    'szerokość geograficzna (tx)': 'Latitude (TX)',
    'latitude (tx)': 'Latitude (TX)',
    
    'zem. délka (tx)': 'Longitude (TX)',
    'längenkreis (tx)': 'Longitude (TX)',
    'longitudine (tx)': 'Longitude (TX)',
    'długość geograficzna (tx)': 'Longitude (TX)',
    'longitude (tx)': 'Longitude (TX)',

    'altitude (tx)': 'Altitude (TX)',
    'höhe (tx)': 'Altitude (TX)',
    'seehöhe (tx)': 'Altitude (TX)',
    'altezza (tx)': 'Altitude (TX)',
    'altitudine (tx)': 'Altitude (TX)',
    'wysokość (tx)': 'Altitude (TX)',
    'výška (tx)': 'Altitude (TX)',
    'nadm. výška (tx)': 'Altitude (TX)',

    'hauteur d\'antenne (tx)': 'Antenna Height (TX)',
    'antenna height (tx)': 'Antenna Height (TX)',
    'antennenhöhe (tx)': 'Antenna Height (TX)',
    'altezza antenna (tx)': 'Antenna Height (TX)',
    'altezza dell\'antenna (tx)': 'Antenna Height (TX)',
    'wysokość anteny (tx)': 'Antenna Height (TX)',
    'výška antény (tx)': 'Antenna Height (TX)',

    'zem. šířka (rx)': 'Latitude (RX)',
    'breitenkreis (rx)': 'Latitude (RX)',
    'latitudine (rx)': 'Latitude (RX)',
    'szerokość geograficzna (rx)': 'Latitude (RX)',
    'latitude (rx)': 'Latitude (RX)',
    
    'zem. délka (rx)': 'Longitude (RX)',
    'längenkreis (rx)': 'Longitude (RX)',
    'longitudine (rx)': 'Longitude (RX)',
    'długość geograficzna (rx)': 'Longitude (RX)',
    'longitude (rx)': 'Longitude (RX)',

    'altitude (rx)': 'Altitude (RX)',
    'höhe (rx)': 'Altitude (RX)',
    'seehöhe (rx)': 'Altitude (RX)',
    'altezza (rx)': 'Altitude (RX)',
    'altitudine (rx)': 'Altitude (RX)',
    'wysokość (rx)': 'Altitude (RX)',
    'výška (rx)': 'Altitude (RX)',
    'nadm. výška (rx)': 'Altitude (RX)'
  };

  if (headerMap[lowerH]) {
    return headerMap[lowerH];
  }
  
  return header;
};