import type { SensorReading } from '../shared/types';

export const CRITICAL_TEMP_C = 29.5;
const HISTORY_LIMIT = 30;
const NOMINAL_TEMP_C = 27.2;
const NOMINAL_PH = 8.1;

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function jitter(center: number, spread: number): number {
  return center + (Math.random() * 2 - 1) * spread;
}

export class CoralPulseSimulator {
  private heatwave = false;
  private recoveryPct = 64.0;
  private currentTempC = NOMINAL_TEMP_C;
  private history: SensorReading[] = [];
  private timerId: number | null = null;
  private listener: ((reading: SensorReading) => void) | null = null;

  start(onReading: (reading: SensorReading) => void): void {
    this.listener = onReading;
    if (this.history.length === 0) {
      this.emitNext();
    } else {
      onReading(this.history[this.history.length - 1]);
    }
    if (this.timerId === null) {
      this.timerId = window.setInterval(() => this.emitNext(), 1000);
    }
  }

  stop(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  triggerHeatwave(): SensorReading {
    this.heatwave = true;
    this.currentTempC = Math.max(this.currentTempC, 29.75);
    return this.emitNext();
  }

  resetNormal(): SensorReading {
    this.heatwave = false;
    this.currentTempC = NOMINAL_TEMP_C;
    return this.emitNext();
  }

  getHistory(): readonly SensorReading[] {
    return this.history;
  }

  private emitNext(): SensorReading {
    if (this.heatwave) {
      const target = jitter(30.3, 0.35);
      this.currentTempC = Math.max(29.65, this.currentTempC + (target - this.currentTempC) * 0.55);
      this.recoveryPct = Math.max(0, this.recoveryPct - 0.03);
    } else {
      this.currentTempC = jitter(NOMINAL_TEMP_C, 0.4);
      this.recoveryPct = Math.min(100, this.recoveryPct + 0.06);
    }

    const tempC = round(this.currentTempC, 2);
    const ph = round(jitter(this.heatwave ? 8.03 : NOMINAL_PH, 0.03), 2);
    const reefRecoveryPct = round(this.recoveryPct, 2);

    const reading: SensorReading = {
      timestamp: Date.now(),
      tempC,
      ph,
      reefRecoveryPct,
      status: tempC > CRITICAL_TEMP_C ? 'alerte' : 'nominal',
    };

    this.history.push(reading);
    if (this.history.length > HISTORY_LIMIT) {
      this.history.shift();
    }

    this.listener?.(reading);
    return reading;
  }
}
