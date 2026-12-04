// Paysage sonore génératif 100 % Web Audio API.
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export class HallAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private padGain: GainNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private padOsc1: OscillatorNode | null = null;
  private padOsc2: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private lfo: OscillatorNode | null = null;
  private playing = false;
  private progress = 0;
  private lastApplied = -1;

  constructor(private active: boolean) {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.silence();
      else this.start();
    });
  }

  get enabled(): boolean {
    return this.active;
  }

  toggle(): void {
    this.active = !this.active;
    if (this.active) this.start();
    else this.silence();
  }

  start(): void {
    if (!this.active || document.hidden || typeof AudioContext === 'undefined') return;
    if (!this.ctx) this.buildGraph();
    const ctx = this.ctx;
    if (!ctx || (this.playing && ctx.state === 'running')) return;
    // Un premier resume() peut rester en attente jusqu’au geste utilisateur.
    void ctx.resume().catch(() => {});
    this.syncPlayback();
  }

  private buildGraph(): void {
    const ctx = new AudioContext();
    this.ctx = ctx;
    ctx.addEventListener('statechange', () => this.syncPlayback());

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.master = master;

    // Voix 1 : nappe sinusoïdale pure et aérienne (2006 / 2036 / 2046)
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 920;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.42;
    padFilter.connect(padGain).connect(master);

    const p1 = ctx.createOscillator();
    const p2 = ctx.createOscillator();
    p1.type = 'sine';
    p2.type = 'sine';
    p1.frequency.value = 196;
    p2.frequency.value = 293.66;
    p1.connect(padFilter);
    p2.connect(padFilter);
    p1.start();
    p2.start();
    this.padFilter = padFilter;
    this.padGain = padGain;
    this.padOsc1 = p1;
    this.padOsc2 = p2;

    // Voix 2 : bourdonnement grave modulé des datacenters (2026 → 2034)
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 160;
    droneFilter.Q.value = 2.4;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0;
    droneFilter.connect(droneGain).connect(master);

    const d1 = ctx.createOscillator();
    const d2 = ctx.createOscillator();
    d1.type = 'sawtooth';
    d2.type = 'triangle';
    d1.frequency.value = 55;
    d2.frequency.value = 110.7;
    d1.connect(droneFilter);
    d2.connect(droneFilter);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 1.4;
    lfoGain.gain.value = 3.2;
    lfo.connect(lfoGain).connect(d1.frequency);

    d1.start();
    d2.start();
    lfo.start();
    this.droneFilter = droneFilter;
    this.droneGain = droneGain;
    this.lfo = lfo;
  }

  private ramp(param: AudioParam, value: number, sec = 0.14): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(value, now + sec);
  }

  private syncPlayback(): void {
    if (!this.ctx || !this.master) return;
    if (this.ctx.state !== 'running') {
      this.playing = false;
      return;
    }
    if (!this.active || document.hidden || this.playing) return;
    this.playing = true;
    this.lastApplied = -1;
    this.update(this.progress);
    this.ramp(this.master.gain, 0.12, 0.25);
  }

  private silence(): void {
    if (!this.ctx || !this.master) return;
    this.playing = false;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(0, now);
    void this.ctx.suspend().catch(() => {});
  }

  update(scrollProgress: number): void {
    this.progress = clamp(scrollProgress, 0, 1);
    if (!this.active || !this.ctx || this.ctx.state !== 'running') return;
    if (this.lastApplied >= 0 && Math.abs(this.progress - this.lastApplied) < 0.002) return;
    this.lastApplied = this.progress;

    const s = this.progress;
    // Tension datacenters : monte de 0.22 à 0.56 puis s’éteint proprement sur 0.64 → 0.78
    const heat = smooth(0.20, 0.54, s) * (1 - smooth(0.64, 0.78, s));
    // Bifurcation Corail-Pulse (0.68 → 0.85) puis silence apaisé (0.85 → 1.00)
    const coral = smooth(0.66, 0.76, s) * (1 - smooth(0.84, 0.96, s));
    const silence = smooth(0.84, 0.98, s);

    // Nappe sinusoïdale : calme initial -> éclaircie Corail -> souffle cristallin presque silencieux en 2046
    const f1 = 196 + coral * 24 + silence * 24;
    const f2 = 293.66 + coral * 36.3 + silence * 146.3;
    const padVol = clamp((0.42 * (1 - heat * 0.45) + coral * 0.14) * (1 - silence * 0.88) + silence * 0.045, 0.03, 0.48);
    const padCut = 900 + coral * 580 + silence * 900 - heat * 360;

    if (this.padOsc1) this.ramp(this.padOsc1.frequency, f1, 0.18);
    if (this.padOsc2) this.ramp(this.padOsc2.frequency, f2, 0.18);
    if (this.padGain) this.ramp(this.padGain.gain, padVol, 0.16);
    if (this.padFilter) this.ramp(this.padFilter.frequency, padCut, 0.16);

    // Bourdonnement datacenters
    if (this.droneGain) this.ramp(this.droneGain.gain, heat * 0.52, 0.14);
    if (this.droneFilter) this.ramp(this.droneFilter.frequency, 130 + heat * 540, 0.14);
    if (this.lfo) this.ramp(this.lfo.frequency, 0.9 + heat * 3.8, 0.18);
  }

  playChoice(val: 'ai' | 'sober'): void {
    if (!this.active || !this.ctx || !this.master || document.hidden) return;
    const ctx = this.ctx;
    if (ctx.state !== 'running') {
      void ctx.resume().then(() => {
        if (ctx.state === 'running') this.playChoice(val);
      }).catch(() => {});
      return;
    }
    const now = ctx.currentTime;

    if (val === 'ai') {
      // Impulsion grave/cuivrée brève (~110 ms)
      const osc = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(148, now);
      osc.frequency.linearRampToValueAtTime(86, now + 0.11);
      flt.type = 'lowpass';
      flt.frequency.value = 380;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.25, now + 0.014);
      g.gain.linearRampToValueAtTime(0.0001, now + 0.115);
      osc.connect(flt).connect(g).connect(this.master);
      osc.start(now);
      osc.stop(now + 0.13);
      return;
    }

    // Tintement cristallin court à deux harmoniques (~140 ms)
    for (const [freq, delay] of [[587.33, 0], [880, 0.036]] as const) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t0 = now + delay;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.17, t0 + 0.012);
      g.gain.linearRampToValueAtTime(0.0001, t0 + 0.14);
      osc.connect(g).connect(this.master);
      osc.start(t0);
      osc.stop(t0 + 0.15);
    }
  }
}
