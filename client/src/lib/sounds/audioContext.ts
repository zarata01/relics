let context: AudioContext | null = null;

export function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!context) context = new AudioContext();
  if (context.state === "suspended") void context.resume().catch(() => {});
  return context;
}

export function tone(options: {
  frequency: number;
  duration?: number;
  type?: OscillatorType;
  volume?: number;
  endFrequency?: number;
  delay?: number;
}) {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime + (options.delay ?? 0);
  const duration = options.duration ?? 0.12;
  const gain = ctx.createGain();
  const osc = ctx.createOscillator();
  osc.type = options.type ?? "sine";
  osc.frequency.setValueAtTime(options.frequency, now);
  if (options.endFrequency) osc.frequency.exponentialRampToValueAtTime(Math.max(20, options.endFrequency), now + duration);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, options.volume ?? 0.035), now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function noise(options: { duration?: number; volume?: number; filter?: number }) {
  const ctx = getAudioContext();
  if (!ctx) return;
  const duration = options.duration ?? 0.08;
  const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * duration)), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  filter.type = "bandpass";
  filter.frequency.value = options.filter ?? 900;
  filter.Q.value = 1.2;
  gain.gain.setValueAtTime(Math.max(0.0001, options.volume ?? 0.025), ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
  source.buffer = buffer;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start();
}
