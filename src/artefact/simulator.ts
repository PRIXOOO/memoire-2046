import type { SensorReading } from '../shared/types';

export const CRITICAL_TEMP_C = 29.5;
export const SAMPLE_INTERVAL_MS = 2000;
const SAMPLES = 30;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const round2 = (v: number) => Math.round(v * 100) / 100;

export interface RenderSnapshot {
  latest: SensorReading;
  series: readonly number[];
  timestamps: readonly number[];
  displayTemp: number;
  displayPh: number;
  displayRecovery: number;
  heatwave: boolean;
}

export class CoralPulseSimulator {
  private heatwave = false;
  private history: SensorReading[] = [];
  private displaySeries: number[] = [];
  private displayTemp = 27.24;
  private displayPh = 8.12;
  private displayRecovery = 93.6;
  private recoveryState = 93.6;
  private sampleStep = 0;
  private animPhase = 0;

  constructor() {
    const now = Date.now();
    for (let i = 0; i < SAMPLES; i++) {
      const ts = now - (SAMPLES - 1 - i) * SAMPLE_INTERVAL_MS;
      const tempC = round2(27.24 + Math.sin(i * 0.42) * 0.16 + Math.cos(i * 0.87) * 0.06);
      const ph = round2(8.12 + Math.sin(i * 0.35) * 0.015);
      this.history.push({
        timestamp: ts,
        tempC,
        ph,
        reefRecoveryPct: 93.6,
        status: tempC >= CRITICAL_TEMP_C ? 'alerte' : 'nominal',
      });
    }
    this.displaySeries = this.history.map(h => h.tempC);
    const last = this.history[SAMPLES - 1];
    this.displayTemp = last.tempC;
    this.displayPh = last.ph;
    this.displayRecovery = last.reefRecoveryPct;
  }

  get isHeatwave(): boolean {
    return this.heatwave;
  }

  /** Échantillonnage capteur discret (~toutes les 2 s) : ajoute une mesure horodatée réelle à l'historique. */
  sample(now = Date.now(), immediateTransition = false): SensorReading {
    this.sampleStep += 1;
    const prev = this.history[this.history.length - 1];
    const noise = (Math.random() * 2 - 1) * 0.06;
    const wave = Math.sin(this.sampleStep * 0.48) * 0.11 + Math.cos(this.sampleStep * 0.93) * 0.05;

    let nextTemp: number;
    let nextPh: number;
    if (this.heatwave) {
      const target = 30.22 + wave + noise;
      nextTemp = immediateTransition ? Math.max(29.88, target) : prev.tempC + (target - prev.tempC) * 0.58;
      nextTemp = clamp(nextTemp, 29.62, 31.1);
      const phTarget = 7.96 + (Math.random() * 2 - 1) * 0.012;
      nextPh = immediateTransition ? 7.98 : prev.ph + (phTarget - prev.ph) * 0.55;
      this.recoveryState = Math.max(63.8, this.recoveryState - (immediateTransition ? 5.2 : 4.6));
    } else {
      const target = 27.24 + wave + noise;
      nextTemp = immediateTransition ? Math.min(27.45, target) : prev.tempC + (target - prev.tempC) * 0.62;
      nextTemp = clamp(nextTemp, 26.75, 27.85);
      const phTarget = 8.12 + (Math.random() * 2 - 1) * 0.012;
      nextPh = immediateTransition ? 8.11 : prev.ph + (phTarget - prev.ph) * 0.55;
      this.recoveryState = Math.min(93.8, this.recoveryState + (immediateTransition ? 5.8 : 4.8));
    }

    const tempC = round2(nextTemp);
    const reading: SensorReading = {
      timestamp: now,
      tempC,
      ph: round2(nextPh),
      reefRecoveryPct: round2(this.recoveryState),
      status: tempC >= CRITICAL_TEMP_C ? 'alerte' : 'nominal',
    };
    this.history.push(reading);
    if (this.history.length > SAMPLES) this.history.shift();
    return reading;
  }

  triggerHeatwave(): SensorReading {
    this.heatwave = true;
    return this.sample(Date.now(), true);
  }

  resetNormal(): SensorReading {
    this.heatwave = false;
    return this.sample(Date.now(), true);
  }

  /** Interpolation visuelle 60 FPS vers les mesures horodatées (ne génère jamais de fausses mesures). */
  interpolate(dtSec: number, instant = false): RenderSnapshot {
    const dt = clamp(dtSec, 0, 0.08);
    if (!instant) this.animPhase += dt;
    const k = instant ? 1 : 1 - Math.exp(-dt * 4.8);
    const kBio = instant ? 1 : 1 - Math.exp(-dt * 2.2); // Inertie biologique plus progressive du corail

    const series = new Array<number>(SAMPLES);
    const timestamps = new Array<number>(SAMPLES);
    for (let i = 0; i < SAMPLES; i++) {
      const target = this.history[i].tempC;
      this.displaySeries[i] += (target - this.displaySeries[i]) * k;
      const micro = instant ? 0 : Math.sin(this.animPhase * 1.15 - (SAMPLES - 1 - i) * 0.35) * 0.014;
      series[i] = this.displaySeries[i] + micro;
      timestamps[i] = this.history[i].timestamp;
    }

    const latest = this.history[SAMPLES - 1];
    this.displayTemp += (latest.tempC - this.displayTemp) * k;
    this.displayPh += (latest.ph - this.displayPh) * k;
    this.displayRecovery += (latest.reefRecoveryPct - this.displayRecovery) * kBio;

    return {
      latest,
      series,
      timestamps,
      displayTemp: this.displayTemp,
      displayPh: this.displayPh,
      displayRecovery: this.displayRecovery,
      heatwave: this.heatwave,
    };
  }

  getHistory(): readonly SensorReading[] {
    return this.history;
  }
}
