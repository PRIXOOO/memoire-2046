import type { SensorReading } from '../shared/types';

export const CRITICAL_TEMP_C = 29.5;
const SAMPLES = 30;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const round2 = (v: number) => Math.round(v * 100) / 100;
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export interface LiveTelemetryFrame {
  reading: SensorReading;
  series: readonly number[];
  heatBlend: number;
  heatwave: boolean;
}

export class CoralPulseSimulator {
  private heatwave = false;
  private heatBlend = 0;
  private temp = 27.24;
  private ph = 8.12;
  private recovery = 93.6;
  private base: number[];
  private cur: number[];
  private tgt: number[];
  private phase = 0;
  private driftAcc = 0;
  private history: SensorReading[] = [];

  constructor() {
    this.base = Array.from({ length: SAMPLES }, (_, i) =>
      27.24 + Math.sin(i * 0.42) * 0.16 + Math.cos(i * 0.91) * 0.07,
    );
    this.cur = [...this.base];
    this.tgt = [...this.base];
    this.syncTargets();
  }

  get isHeatwave(): boolean {
    return this.heatwave;
  }

  triggerHeatwave(): void {
    this.heatwave = true;
    this.syncTargets();
  }

  resetNormal(): void {
    this.heatwave = false;
    this.syncTargets();
  }

  private syncTargets(): void {
    for (let i = 0; i < SAMPLES; i++) {
      const ramp = smoothstep(0.42, 0.96, i / (SAMPLES - 1));
      const crest = this.heatwave ? 3.0 * ramp : 0;
      this.tgt[i] = this.base[i] + crest;
    }
  }

  step(dtSec: number, instant = false): LiveTelemetryFrame {
    const dt = clamp(dtSec, 0, 0.08);
    if (!instant) {
      this.phase += dt;
      this.driftAcc += dt;
      if (this.driftAcc >= 3.2) {
        this.driftAcc = 0;
        const next = 27.24 + Math.sin(this.phase * 0.27) * 0.17 + Math.cos(this.phase * 0.63) * 0.08;
        this.base.shift();
        this.base.push(next);
        this.syncTargets();
      }
    }

    // Interpolation organique (~0,9 s pour atteindre >96 % de la cible)
    const k = instant ? 1 : 1 - Math.exp(-dt * 4.2);
    this.heatBlend += ((this.heatwave ? 1 : 0) - this.heatBlend) * k;

    const series = new Array<number>(SAMPLES);
    for (let i = 0; i < SAMPLES; i++) {
      this.cur[i] += (this.tgt[i] - this.cur[i]) * k;
      const sway = instant
        ? 0
        : Math.sin(this.phase * 1.15 - (SAMPLES - 1 - i) * 0.38) * 0.024
          + Math.cos(this.phase * 2.25 + i * 0.65) * 0.01;
      series[i] = this.cur[i] + sway;
    }

    const liveTemp = series[SAMPLES - 1];
    const tgtPh = this.heatwave ? 7.96 : 8.12;
    const tgtRec = this.heatwave ? 64.0 : 93.6;
    this.temp = liveTemp;
    this.ph += (tgtPh - this.ph) * k;
    this.recovery += (tgtRec - this.recovery) * k;

    const phWave = instant ? 0 : Math.sin(this.phase * 0.9) * 0.008;
    const recWave = instant ? 0 : Math.cos(this.phase * 0.7) * 0.15;
    const tempC = round2(this.temp);
    const reading: SensorReading = {
      timestamp: Date.now(),
      tempC,
      ph: round2(this.ph + phWave),
      reefRecoveryPct: round2(clamp(this.recovery + recWave, 0, 100)),
      status: tempC >= CRITICAL_TEMP_C ? 'alerte' : 'nominal',
    };

    this.history = [reading];
    return { reading, series, heatBlend: this.heatBlend, heatwave: this.heatwave };
  }

  getHistory(): readonly SensorReading[] {
    return this.history;
  }
}
