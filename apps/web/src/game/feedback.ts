/**
 * Ses ve titreşim (Ayarlar → Ses, Titreşim). Sesler Web Audio ile anında üretilir: ses dosyası yok,
 * çevrimdışı çalışır. iOS'ta sessiz düğmesine uyulsun diye ses oturumu "ambient" yapılır.
 */
export type SoundName = "card" | "trick" | "penalty" | "turn" | "big" | "win";

interface Tone {
  readonly freq: number;
  readonly to?: number;
  readonly dur: number;
  readonly type: OscillatorType;
  readonly gain: number;
  readonly delay?: number;
}

const SOUNDS: Readonly<Record<SoundName, readonly Tone[]>> = {
  // Kart masaya düşer: kısa, alçak "tık".
  card: [{ freq: 220, to: 90, dur: 0.06, type: "triangle", gain: 0.22 }],
  // El toplanır: yumuşak iki ses.
  trick: [
    { freq: 520, dur: 0.08, type: "sine", gain: 0.1 },
    { freq: 660, dur: 0.1, type: "sine", gain: 0.1, delay: 0.07 },
  ],
  // Ceza aldın: inen ses.
  penalty: [{ freq: 300, to: 160, dur: 0.22, type: "sawtooth", gain: 0.06 }],
  // Sıra sende: tek yumuşak çan.
  turn: [{ freq: 880, dur: 0.12, type: "sine", gain: 0.06 }],
  // Büyük an (Pişti, okeyle bitirme, mars): üç notalı çıkış.
  big: [
    { freq: 523, dur: 0.1, type: "triangle", gain: 0.1 },
    { freq: 659, dur: 0.1, type: "triangle", gain: 0.1, delay: 0.09 },
    { freq: 784, dur: 0.22, type: "triangle", gain: 0.11, delay: 0.18 },
  ],
  // Maçı aldın: dört notalı kutlama.
  win: [
    { freq: 523, dur: 0.12, type: "triangle", gain: 0.1 },
    { freq: 659, dur: 0.12, type: "triangle", gain: 0.1, delay: 0.12 },
    { freq: 784, dur: 0.12, type: "triangle", gain: 0.1, delay: 0.24 },
    { freq: 1047, dur: 0.4, type: "triangle", gain: 0.12, delay: 0.36 },
  ],
};

type AudioCtor = typeof AudioContext;

let ctx: AudioContext | null = null;

function context(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor = (globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: AudioCtor }).webkitAudioContext) as
    | AudioCtor
    | undefined;
  if (!Ctor) return null;
  try {
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    // Yalnız tür seçilmemişse: mikrofon açıkken "play-and-record"dur (online/voice.ts), onu bozma.
    if (session && session.type === "auto") session.type = "ambient";
    ctx = new Ctor();
  } catch {
    ctx = null;
  }
  return ctx;
}

/** Tarayıcılar sesi ancak bir dokunuştan sonra açar: ilk dokunuşta çağrılır. */
export function unlockAudio(): void {
  const c = context();
  if (c && c.state === "suspended") void c.resume().catch(() => undefined);
}

export function playSound(name: SoundName): void {
  const c = context();
  if (!c || c.state !== "running") return;
  const t0 = c.currentTime;
  for (const tone of SOUNDS[name]) {
    const start = t0 + (tone.delay ?? 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = tone.type;
    osc.frequency.setValueAtTime(tone.freq, start);
    if (tone.to !== undefined) osc.frequency.exponentialRampToValueAtTime(tone.to, start + tone.dur);
    gain.gain.setValueAtTime(tone.gain, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.dur);
    osc.connect(gain).connect(c.destination);
    osc.start(start);
    osc.stop(start + tone.dur + 0.02);
  }
}

/** Tahtaya vuran pulun ya da zarın tıkırtısı: `pitch` (Hz) büyüdükçe ince. */
export function playKnock(pitch: number, gain: number, dur = 0.07): void {
  const c = context();
  if (!c || c.state !== "running") return;
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 4;
  const source = c.createBufferSource();
  const filter = c.createBiquadFilter();
  const volume = c.createGain();
  source.buffer = buffer;
  filter.type = "bandpass";
  filter.frequency.value = pitch;
  filter.Q.value = 2.2;
  volume.gain.value = gain;
  source.connect(filter).connect(volume).connect(c.destination);
  source.start();
}

/** Titreşim yalnız destekleyen cihazlarda (Android); iOS Safari'de sessizce yok sayılır. */
export function vibrate(pattern: number | readonly number[]): void {
  try {
    navigator.vibrate?.(pattern as number | number[]);
  } catch {
    // Desteklenmiyor.
  }
}
