/**
 * Lokale Klang-Engine für FocusFlow.
 * Alle Geräuschkulissen werden vollständig per Web Audio API synthetisiert –
 * keine externen Audiodateien, keine Netzwerkzugriffe, keine dichten JS-Timer.
 */

export type AmbientSoundId =
  | 'rain'
  | 'thunder'
  | 'ocean'
  | 'fire'
  | 'library'
  | 'cafe'
  | 'forest'
  | 'wind'
  | 'keyboard'
  | 'white'
  | 'brown'
  | 'pink';

export interface AmbientSoundDef {
  id: AmbientSoundId;
  name: string;
  description: string;
  group: 'Natur' | 'Orte' | 'Rauschen';
  accent: string;
}

export const AMBIENT_SOUNDS: AmbientSoundDef[] = [
  { id: 'rain', name: 'Regen', description: 'Gleichmäßiger Regen auf Glas', group: 'Natur', accent: '#60A5FA' },
  { id: 'thunder', name: 'Gewitter', description: 'Regen mit fernem Donnergrollen', group: 'Natur', accent: '#818CF8' },
  { id: 'ocean', name: 'Meeresrauschen', description: 'Sanfte Wellen am Strand', group: 'Natur', accent: '#38BDF8' },
  { id: 'fire', name: 'Kaminfeuer', description: 'Knisterndes Feuer im Kamin', group: 'Natur', accent: '#FB923C' },
  { id: 'forest', name: 'Wald', description: 'Wind in den Blättern und Vogelrufe', group: 'Natur', accent: '#34D399' },
  { id: 'wind', name: 'Wind', description: 'Ruhiger Wind über freiem Feld', group: 'Natur', accent: '#94A3B8' },
  { id: 'library', name: 'Bibliothek', description: 'Stille mit sanftem Raumklang', group: 'Orte', accent: '#A78BFA' },
  { id: 'cafe', name: 'Café', description: 'Gedämpftes Stimmengewirr', group: 'Orte', accent: '#FBBF24' },
  { id: 'keyboard', name: 'Tastatur', description: 'Leises Tippen im Hintergrund', group: 'Orte', accent: '#F472B6' },
  { id: 'white', name: 'White Noise', description: 'Ausgeglichenes Breitbandrauschen', group: 'Rauschen', accent: '#E2E8F0' },
  { id: 'brown', name: 'Brown Noise', description: 'Tiefes, warmes Rauschen', group: 'Rauschen', accent: '#B45309' },
  { id: 'pink', name: 'Pink Noise', description: 'Natürliches Rauschen mit weichem Verlauf', group: 'Rauschen', accent: '#FB7185' },
];

export const ALARM_SOUNDS: { id: string; name: string; description: string }[] = [
  { id: 'glocke', name: 'Glocke', description: 'Klarer, heller Glockenton' },
  { id: 'sanft', name: 'Sanft', description: 'Ruhiger Dreiklang' },
  { id: 'digital', name: 'Digital', description: 'Kurze, prägnante Signaltöne' },
  { id: 'gong', name: 'Gong', description: 'Tiefer, langer Gong' },
  { id: 'natur', name: 'Vogelruf', description: 'Sanfte Vogelrufe' },
  { id: 'kein', name: 'Kein Ton', description: 'Nur optische Benachrichtigung' },
];

type NoiseKind = 'white' | 'pink' | 'brown';

interface NoiseOptions {
  gain?: number;
  rate?: number;
  filter?: { type: BiquadFilterType; frequency: number; q?: number };
  gainLfo?: { rate: number; depth: number };
  freqLfo?: { rate: number; depth: number };
}

interface SoundInstance {
  bus: GainNode;
  stop: () => void;
}

interface LayerHandle {
  stop: () => void;
}

function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fillNoise(data: Float32Array, kind: NoiseKind, seed = 1337): Float32Array {
  const random = seededRandom(seed);
  if (kind === 'white') {
    for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;
    return data;
  }
  if (kind === 'pink') {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < data.length; i++) {
      const white = random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.1;
      b6 = white * 0.115926;
    }
    return data;
  }
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  return data;
}

function fillBirds(buffer: AudioBuffer): void {
  const sr = buffer.sampleRate;
  const data = buffer.getChannelData(0);
  const random = seededRandom(4711);
  const chirps = 11;
  for (let c = 0; c < chirps; c++) {
    const start = Math.floor((c / chirps) * (buffer.duration - 0.7) * sr) + Math.floor(random() * sr * 0.15);
    const notes = 1 + Math.floor(random() * 3);
    let cursor = start;
    const base = 2200 + random() * 1300;
    const amp = 0.1 + random() * 0.16;
    for (let n = 0; n < notes; n++) {
      const dur = Math.floor((0.05 + random() * 0.07) * sr);
      const sweep = 1 + (random() > 0.5 ? 1 : -0.75) * (0.15 + random() * 0.2);
      for (let i = 0; i < dur && cursor + i < data.length; i++) {
        const t = i / dur;
        const env = Math.sin(Math.PI * t) ** 2;
        const freq = base * (1 + (sweep - 1) * t);
        data[cursor + i] += Math.sin((2 * Math.PI * freq * i) / sr) * env * amp;
      }
      cursor += dur + Math.floor((0.03 + random() * 0.05) * sr);
    }
  }
}

function fillCrackles(buffer: AudioBuffer): void {
  const sr = buffer.sampleRate;
  const data = buffer.getChannelData(0);
  const random = seededRandom(9001);
  const seconds = buffer.duration;
  for (let t = 0; t < seconds; t += 0.012 + random() * 0.045) {
    const start = Math.floor(t * sr);
    const len = Math.floor((0.004 + random() * 0.016) * sr);
    const amp = 0.15 + random() * 0.55;
    const decay = 0.002 + random() * 0.006;
    for (let i = 0; i < len && start + i < data.length; i++) {
      const sec = i / sr;
      const env = Math.exp(-sec / decay);
      data[start + i] += (random() * 2 - 1) * env * amp;
    }
  }
}

function fillKeyboard(buffer: AudioBuffer): void {
  const sr = buffer.sampleRate;
  const data = buffer.getChannelData(0);
  const random = seededRandom(2024);
  const seconds = buffer.duration;
  for (let t = 0.08; t < seconds - 0.1; t += 0.13 + random() * 0.24) {
    const start = Math.floor(t * sr);
    const len = Math.floor(0.032 * sr);
    const amp = 0.14 + random() * 0.16;
    const pitch = 120 + random() * 70;
    for (let i = 0; i < len && start + i < data.length; i++) {
      const sec = i / sr;
      const click = (random() * 2 - 1) * Math.exp(-sec / 0.0045);
      const thump = Math.sin(2 * Math.PI * pitch * sec) * Math.exp(-sec / 0.018) * 0.9;
      data[start + i] += (click * 0.7 + thump) * amp;
    }
  }
}

class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private instances = new Map<AmbientSoundId, SoundInstance>();
  private volumes = new Map<AmbientSoundId, number>();
  private buffers = new WeakMap<AudioContext, Map<string, AudioBuffer>>();
  private masterVolume = 0.6;
  private muted = false;

  get supported(): boolean {
    return typeof window !== 'undefined' && Boolean(window.AudioContext);
  }

  get contextState(): string | null {
    return this.ctx?.state ?? null;
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (!this.supported) return null;
    const ctx = new AudioContext({ latencyHint: 'playback' });
    this.master = ctx.createGain();
    this.master.gain.value = this.effectiveMaster();
    this.master.connect(ctx.destination);
    this.ctx = ctx;
    return ctx;
  }

  private effectiveMaster(): number {
    return this.muted ? 0 : Math.max(0, Math.min(1, this.masterVolume));
  }

  /** Muss aus einer Nutzerinteraktion heraus aufgerufen werden. */
  async unlock(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    try {
      if (ctx.state === 'suspended') await ctx.resume();
      return true;
    } catch {
      return false;
    }
  }

  setMasterVolume(volume0to1: number): void {
    this.masterVolume = Math.max(0, Math.min(1, Number(volume0to1) || 0));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.effectiveMaster(), this.ctx.currentTime, 0.05);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.effectiveMaster(), this.ctx.currentTime, 0.05);
    }
  }

  getMasterVolume(): number {
    return this.masterVolume;
  }

  isMuted(): boolean {
    return this.muted;
  }

  getVolumes(): Record<string, number> {
    const result: Record<string, number> = {};
    for (const [id, volume] of this.volumes) if (volume > 0) result[id] = volume;
    return result;
  }

  private noiseBuffer(ctx: AudioContext, kind: NoiseKind): AudioBuffer {
    let cache = this.buffers.get(ctx);
    if (!cache) {
      cache = new Map();
      this.buffers.set(ctx, cache);
    }
    const existing = cache.get(kind);
    if (existing) return existing;
    const seconds = 3;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    fillNoise(buffer.getChannelData(0), kind, kind === 'white' ? 101 : kind === 'pink' ? 202 : 303);
    cache.set(kind, buffer);
    return buffer;
  }

  private specialBuffer(ctx: AudioContext, kind: 'birds' | 'crackles' | 'keyboard'): AudioBuffer {
    let cache = this.buffers.get(ctx);
    if (!cache) {
      cache = new Map();
      this.buffers.set(ctx, cache);
    }
    const existing = cache.get(kind);
    if (existing) return existing;
    const spec = kind === 'birds' ? { seconds: 9, fill: fillBirds } : kind === 'crackles' ? { seconds: 3, fill: fillCrackles } : { seconds: 5, fill: fillKeyboard };
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * spec.seconds), ctx.sampleRate);
    spec.fill(buffer);
    cache.set(kind, buffer);
    return buffer;
  }

  private addLayer(ctx: AudioContext, out: AudioNode, buffer: AudioBuffer, options: NoiseOptions = {}): LayerHandle {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    if (options.rate) source.playbackRate.value = options.rate;

    let head: AudioNode = source;
    let filter: BiquadFilterNode | null = null;
    if (options.filter) {
      filter = ctx.createBiquadFilter();
      filter.type = options.filter.type;
      filter.frequency.value = options.filter.frequency;
      if (options.filter.q !== undefined) filter.Q.value = options.filter.q;
      head.connect(filter);
      head = filter;
    }
    const gain = ctx.createGain();
    const baseGain = options.gain ?? 1;
    gain.gain.value = baseGain;
    head.connect(gain);
    gain.connect(out);

    const oscillators: OscillatorNode[] = [];
    const extras: AudioNode[] = [];
    if (options.gainLfo && options.gainLfo.depth > 0) {
      const osc = ctx.createOscillator();
      osc.frequency.value = Math.max(0.01, options.gainLfo.rate);
      const depth = ctx.createGain();
      depth.gain.value = baseGain * Math.min(0.95, options.gainLfo.depth);
      osc.connect(depth);
      depth.connect(gain.gain);
      osc.start();
      oscillators.push(osc);
      extras.push(depth);
    }
    if (options.freqLfo && filter && options.filter && options.freqLfo.depth > 0) {
      const osc = ctx.createOscillator();
      osc.frequency.value = Math.max(0.01, options.freqLfo.rate);
      const depth = ctx.createGain();
      depth.gain.value = options.filter.frequency * Math.min(0.9, options.freqLfo.depth);
      osc.connect(depth);
      depth.connect(filter.frequency);
      osc.start();
      oscillators.push(osc);
      extras.push(depth);
    }

    source.start();
    return {
      stop: () => {
        try {
          source.stop();
        } catch {
          // Quelle wurde bereits gestoppt
        }
        for (const osc of oscillators) {
          try {
            osc.stop();
          } catch {
            // ignorieren
          }
        }
        setTimeout(() => {
          try {
            source.disconnect();
            filter?.disconnect();
            gain.disconnect();
            for (const node of extras) node.disconnect();
          } catch {
            // ignorieren
          }
        }, 60);
      },
    };
  }

  private build(id: AmbientSoundId, ctx: AudioContext, out: AudioNode): LayerHandle[] {
    const white = () => this.noiseBuffer(ctx, 'white');
    const pink = () => this.noiseBuffer(ctx, 'pink');
    const brown = () => this.noiseBuffer(ctx, 'brown');
    switch (id) {
      case 'rain':
        return [
          this.addLayer(ctx, out, white(), { gain: 0.16, rate: 0.92, filter: { type: 'highpass', frequency: 700 } }),
          this.addLayer(ctx, out, white(), { gain: 0.07, rate: 1.04, filter: { type: 'bandpass', frequency: 3800, q: 0.6 }, gainLfo: { rate: 0.37, depth: 0.35 } }),
          this.addLayer(ctx, out, brown(), { gain: 0.16, filter: { type: 'lowpass', frequency: 280 }, freqLfo: { rate: 0.06, depth: 0.2 } }),
        ];
      case 'thunder':
        return [
          ...this.build('rain', ctx, out),
          this.addLayer(ctx, out, brown(), { gain: 0.36, rate: 0.8, filter: { type: 'lowpass', frequency: 82 }, gainLfo: { rate: 0.055, depth: 0.72 } }),
          this.addLayer(ctx, out, brown(), { gain: 0.14, rate: 0.7, filter: { type: 'lowpass', frequency: 150 }, gainLfo: { rate: 0.09, depth: 0.55 } }),
        ];
      case 'ocean':
        return [
          this.addLayer(ctx, out, brown(), { gain: 0.24, rate: 0.85, filter: { type: 'lowpass', frequency: 620 }, gainLfo: { rate: 0.1, depth: 0.55 }, freqLfo: { rate: 0.1, depth: 0.25 } }),
          this.addLayer(ctx, out, pink(), { gain: 0.07, filter: { type: 'bandpass', frequency: 650, q: 0.5 }, gainLfo: { rate: 0.075, depth: 0.7 } }),
          this.addLayer(ctx, out, white(), { gain: 0.025, filter: { type: 'highpass', frequency: 2600 }, gainLfo: { rate: 0.1, depth: 0.8 } }),
        ];
      case 'fire':
        return [
          this.addLayer(ctx, out, brown(), { gain: 0.17, rate: 0.9, filter: { type: 'lowpass', frequency: 420 }, gainLfo: { rate: 1.7, depth: 0.28 } }),
          this.addLayer(ctx, out, this.specialBuffer(ctx, 'crackles'), { gain: 0.26, filter: { type: 'bandpass', frequency: 1900, q: 0.7 } }),
          this.addLayer(ctx, out, brown(), { gain: 0.14, rate: 0.8, filter: { type: 'lowpass', frequency: 170 } }),
        ];
      case 'library':
        return [
          this.addLayer(ctx, out, pink(), { gain: 0.13, filter: { type: 'lowpass', frequency: 850 } }),
          this.addLayer(ctx, out, brown(), { gain: 0.12, rate: 0.8, filter: { type: 'lowpass', frequency: 260 } }),
          this.addLayer(ctx, out, white(), { gain: 0.008, filter: { type: 'bandpass', frequency: 2400, q: 0.8 }, gainLfo: { rate: 0.21, depth: 0.4 } }),
        ];
      case 'cafe':
        return [
          this.addLayer(ctx, out, pink(), { gain: 0.2, filter: { type: 'bandpass', frequency: 620, q: 0.45 }, gainLfo: { rate: 0.31, depth: 0.3 }, freqLfo: { rate: 0.17, depth: 0.18 } }),
          this.addLayer(ctx, out, pink(), { gain: 0.055, filter: { type: 'bandpass', frequency: 1550, q: 1.1 }, gainLfo: { rate: 0.19, depth: 0.45 } }),
          this.addLayer(ctx, out, brown(), { gain: 0.11, rate: 0.9, filter: { type: 'lowpass', frequency: 240 } }),
        ];
      case 'forest':
        return [
          this.addLayer(ctx, out, pink(), { gain: 0.1, filter: { type: 'lowpass', frequency: 1500 }, freqLfo: { rate: 0.08, depth: 0.3 }, gainLfo: { rate: 0.07, depth: 0.25 } }),
          this.addLayer(ctx, out, this.specialBuffer(ctx, 'birds'), { gain: 0.18, filter: { type: 'highpass', frequency: 1200 } }),
          this.addLayer(ctx, out, brown(), { gain: 0.08, rate: 0.9, filter: { type: 'lowpass', frequency: 280 } }),
        ];
      case 'wind':
        return [
          this.addLayer(ctx, out, pink(), { gain: 0.22, filter: { type: 'bandpass', frequency: 440, q: 0.85 }, freqLfo: { rate: 0.06, depth: 0.45 }, gainLfo: { rate: 0.09, depth: 0.5 } }),
          this.addLayer(ctx, out, white(), { gain: 0.018, filter: { type: 'highpass', frequency: 2200 }, gainLfo: { rate: 0.12, depth: 0.7 } }),
        ];
      case 'keyboard':
        return [
          this.addLayer(ctx, out, this.specialBuffer(ctx, 'keyboard'), { gain: 0.5, filter: { type: 'highpass', frequency: 180 } }),
          this.addLayer(ctx, out, pink(), { gain: 0.03, filter: { type: 'lowpass', frequency: 1200 } }),
        ];
      case 'white':
        return [this.addLayer(ctx, out, white(), { gain: 0.11, filter: { type: 'lowpass', frequency: 9500 } })];
      case 'brown':
        return [this.addLayer(ctx, out, brown(), { gain: 0.3, filter: { type: 'lowpass', frequency: 2800 } })];
      case 'pink':
        return [this.addLayer(ctx, out, pink(), { gain: 0.24, filter: { type: 'lowpass', frequency: 7000 } })];
      default:
        return [];
    }
  }

  setSound(id: AmbientSoundId, volume: number): void {
    const vol = Math.max(0, Math.min(1, Number(volume) || 0));
    if (vol <= 0.001) {
      this.stopSound(id);
      return;
    }
    this.volumes.set(id, vol);
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);

    let instance = this.instances.get(id);
    if (!instance) {
      const bus = ctx.createGain();
      bus.gain.value = 0;
      bus.connect(this.master);
      let layers: LayerHandle[] = [];
      try {
        layers = this.build(id, ctx, bus);
      } catch (error) {
        console.error('[sounds] Geräusch konnte nicht erzeugt werden:', error);
        bus.disconnect();
        return;
      }
      instance = {
        bus,
        stop: () => {
          for (const layer of layers) layer.stop();
          setTimeout(() => {
            try {
              bus.disconnect();
            } catch {
              // ignorieren
            }
          }, 80);
        },
      };
      this.instances.set(id, instance);
    }
    instance.bus.gain.setTargetAtTime(vol, ctx.currentTime, 0.12);
  }

  stopSound(id: AmbientSoundId): void {
    this.volumes.delete(id);
    const instance = this.instances.get(id);
    if (!instance) return;
    this.instances.delete(id);
    const ctx = this.ctx;
    if (ctx) {
      try {
        instance.bus.gain.cancelScheduledValues(ctx.currentTime);
        instance.bus.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
      } catch {
        // ignorieren
      }
    }
    setTimeout(() => instance.stop(), 220);
  }

  /** Wendet eine komplette Lautstärke-Karte an (nicht enthaltene Sounds werden gestoppt). */
  applyVolumes(volumes: Record<string, number>): void {
    for (const def of AMBIENT_SOUNDS) {
      const target = Number(volumes[def.id] ?? 0);
      if (target > 0.001) this.setSound(def.id, target);
      else this.stopSound(def.id);
    }
  }

  stopAll(): void {
    for (const id of Array.from(this.instances.keys())) this.stopSound(id);
    this.volumes.clear();
  }

  dispose(): void {
    this.stopAll();
    if (this.ctx) {
      const ctx = this.ctx;
      this.ctx = null;
      this.master = null;
      setTimeout(() => void ctx.close().catch(() => undefined), 300);
    }
  }

  /** Spielt einen synthetischen Alarmton. Funktioniert am zuverlässigsten nach unlock(). */
  async playAlarm(kind: string, volumePercent = 70): Promise<void> {
    if (!kind || kind === 'kein' || kind === 'none') return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Browser blockiert Audio ohne Nutzerinteraktion
      }
    }
    const volume = Math.max(0, Math.min(1, volumePercent / 100));
    if (volume <= 0) return;
    const out = ctx.createGain();
    out.gain.value = volume * 0.75;
    out.connect(ctx.destination);
    const t0 = ctx.currentTime + 0.03;

    const tone = (
      frequency: number,
      start: number,
      duration: number,
      gainValue: number,
      type: OscillatorType = 'sine',
      endFrequency?: number,
    ) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, t0 + start);
      if (endFrequency) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), t0 + start + duration);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0 + start);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainValue), t0 + start + Math.min(0.02, duration * 0.15));
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + start + duration);
      osc.connect(env);
      env.connect(out);
      osc.start(t0 + start);
      osc.stop(t0 + start + duration + 0.05);
      osc.onended = () => {
        try {
          env.disconnect();
          osc.disconnect();
        } catch {
          // ignorieren
        }
      };
    };

    if (kind === 'sanft') {
      for (const repeat of [0, 2.6]) {
        tone(523.25, repeat, 2.2, 0.14, 'sine');
        tone(659.25, repeat + 0.18, 2.0, 0.12, 'sine');
        tone(783.99, repeat + 0.36, 1.9, 0.1, 'sine');
      }
    } else if (kind === 'digital') {
      for (const offset of [0, 0.22, 0.44, 0.88, 1.1, 1.32]) {
        tone(988, offset, 0.12, 0.14, 'square');
      }
    } else if (kind === 'gong') {
      tone(110, 0, 3.8, 0.2, 'sine');
      tone(165, 0.01, 3.4, 0.14, 'sine');
      tone(220, 0.02, 3.0, 0.1, 'sine');
      tone(330, 0.03, 2.4, 0.05, 'sine');
    } else if (kind === 'natur') {
      let cursor = 0;
      for (let i = 0; i < 7; i++) {
        tone(2100 + (i % 3) * 240, cursor, 0.14, 0.16, 'sine', 2900 + (i % 2) * 300);
        cursor += 0.2 + (i % 2) * 0.08;
      }
    } else {
      // glocke (Standard)
      for (const repeat of [0, 1.25]) {
        tone(880, repeat, 1.9, 0.2, 'sine');
        tone(1320, repeat + 0.005, 1.5, 0.1, 'sine');
        tone(1760, repeat + 0.01, 1.1, 0.07, 'sine');
        tone(2640, repeat + 0.015, 0.7, 0.03, 'sine');
      }
    }
    setTimeout(() => {
      try {
        out.disconnect();
      } catch {
        // ignorieren
      }
    }, 6000);
  }
}

export const ambientEngine = new AmbientSoundEngine();

/** Zeigt – nur mit bereits erteilter Berechtigung – eine Systembenachrichtigung. */
export function notifyTimerEnd(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body, icon: '/icons/icon.svg', tag: 'focusflow-timer' });
  } catch {
    // Benachrichtigung nicht verfügbar
  }
}

export function soundLabel(id: AmbientSoundId): string {
  return AMBIENT_SOUNDS.find((s) => s.id === id)?.name ?? id;
}
