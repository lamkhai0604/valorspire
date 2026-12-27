/** Small synthesised sounds, so no audio files are needed. Silent until the player presses something, as browsers require. */
export class Sound {
  on = true;
  private context: AudioContext | null = null;

  /** Call from a press. */
  wake(): void {
    try {
      this.context ??= new AudioContext();
      void this.context.resume();
    } catch {
      this.on = false;
    }
  }

  private get live(): AudioContext | null {
    return this.on ? this.context : null;
  }

  private tone(frequency: number, delay: number, length: number, volume: number, type: OscillatorType = "sine", to?: number): void {
    const context = this.live;
    if (!context) return;
    const at = context.currentTime + delay;
    const voice = context.createOscillator();
    const gain = context.createGain();
    voice.type = type;
    voice.frequency.setValueAtTime(frequency, at);
    if (to) voice.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    voice.connect(gain).connect(context.destination);
    voice.start(at);
    voice.stop(at + length);
  }

  private noise(length: number, volume: number, frequency: number, type: BiquadFilterType = "bandpass"): void {
    const context = this.live;
    if (!context) return;
    const size = Math.floor(context.sampleRate * length);
    const buffer = context.createBuffer(1, size, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / size) ** 2.4;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = buffer;
    filter.type = type;
    filter.frequency.value = frequency;
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(context.destination);
    source.start();
  }

  /** A cracked bell: partials that beat against each other. */
  bell(pitch = 196, volume = 0.16): void {
    for (const [ratio, length, share] of [[0.5, 3.4, 0.7], [1, 2.8, 1], [1.006, 2.6, 0.6], [1.2, 2, 0.6], [1.5, 1.6, 0.35], [2, 1.3, 0.45], [2.74, 0.8, 0.25], [3.76, 0.5, 0.14]] as const) this.tone(pitch * ratio, 0, length, volume * share);
  }

  /** Glass gives way a little more. `step` counts up from 0. */
  crack(step: number): void {
    this.bell(196 - step * 12, 0.12 + 0.025 * step);
    this.noise(0.12, 0.3 + 0.06 * step, 3200);
    for (let i = 0; i < 4 + step; i++) this.tone(2200 + Math.random() * 3000, i * 0.026, 0.08, 0.03, "triangle");
  }

  inhale(length: number): void {
    this.tone(90, 0, length, 0.05, "triangle", 620);
  }

  shatter(power: number): void {
    this.tone(130, 0, 0.95, 0.32 * power + 0.1, "sine", 30);
    this.noise(0.5, 0.32 * power + 0.1, 900, "lowpass");
    this.noise(0.35, 0.3, 5200);
    for (let i = 0; i < 16; i++) this.tone(1800 + Math.random() * 4600, 0.03 + Math.random() * 0.55, 0.16 + Math.random() * 0.3, 0.022, "triangle");
  }

  chime(step: number, bright: boolean): void {
    this.noise(0.22, 0.26, 3600);
    this.tone([523, 587, 659, 784, 880][step % 5]! * (bright ? 2 : 1), 0, 0.7, 0.05, "triangle");
  }

  /** A chord for the result, fuller for a rarer hero. */
  chord(size: number): void {
    [392, 494, 587, 784, 988, 1175].slice(0, size).forEach((f, i) => this.tone(f, i * 0.07, 1.8, 0.07, "triangle"));
  }
}
