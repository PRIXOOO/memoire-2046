import type { SensorReading } from '../shared/types';

export const CRITICAL_TEMP_C = 29.5;
const round2 = (v: number) => Math.round(v * 100) / 100;
const jitter = (c: number, s: number) => c + (Math.random() * 2 - 1) * s;

export class CoralPulseSimulator {
  private heatwave = false;
  private recovery = 64;
  private temp = 27.2;
  private history: SensorReading[] = [];
  private timer: number | null = null;
  private cb: ((r: SensorReading) => void) | null = null;

  start(onReading: (r: SensorReading) => void): void {
    this.cb = onReading;
    if (this.history.length) onReading(this.history.at(-1)!);
    else this.tick();
    this.timer ??= setInterval(() => this.tick(), 1000);
  }

  stop(): void {
    if (this.timer !== null) { clearInterval(this.timer); this.timer = null; }
  }

  triggerHeatwave(): SensorReading {
    this.heatwave = true;
    this.temp = Math.max(this.temp, 29.75);
    return this.tick();
  }

  resetNormal(): SensorReading {
    this.heatwave = false;
    this.temp = 27.2;
    return this.tick();
  }

  getHistory(): readonly SensorReading[] {
    return this.history;
  }

  private tick(): SensorReading {
    if (this.heatwave) {
      this.temp = Math.max(29.65, this.temp + (jitter(30.3, 0.35) - this.temp) * 0.55);
      this.recovery = Math.max(0, this.recovery - 0.03);
    } else {
      this.temp = jitter(27.2, 0.4);
      this.recovery = Math.min(100, this.recovery + 0.06);
    }
    const tempC = round2(this.temp);
    const r: SensorReading = {
      timestamp: Date.now(),
      tempC,
      ph: round2(jitter(this.heatwave ? 8.03 : 8.1, 0.03)),
      reefRecoveryPct: round2(this.recovery),
      status: tempC > CRITICAL_TEMP_C ? 'alerte' : 'nominal',
    };
    this.history.push(r);
    if (this.history.length > 30) this.history.shift();
    this.cb?.(r);
    return r;
  }
}
