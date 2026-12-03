export type EraType = 'reel' | 'futur';

export interface MuseumExhibit {
  id: string;
  year: number;
  era: EraType;
  room: 'oceans' | 'sante' | 'energie' | 'societe';
  title: string;
  summary: string;
  impact: string;
  source?: string;
}

export interface SensorReading {
  timestamp: number;
  tempC: number;
  ph: number;
  reefRecoveryPct: number;
  status: 'nominal' | 'alerte';
}

export interface P2PMessage {
  type: 'fragment' | 'ping' | 'sync-room';
  sender: string;
  payload: string;
  sentAt: number;
}

export interface EroomMeasure {
  page: string;
  transferBytes: number;
  decodedBytes: number;
}
