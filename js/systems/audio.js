export class AudioSystem {
  constructor(settings = {}) {
    this.enabled = settings.sound !== false;
    this.volume = Math.max(0, Math.min(1, Number(settings.volume ?? 0.35)));
    this.context = null;
    this.master = null;
    this.unlocked = false;
  }

  unlock() {
    if (this.unlocked) {
      if (this.context?.state === 'suspended') this.context.resume().catch(() => {});
      return;
    }
    const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioContext) return;
    try {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = this.enabled ? this.volume : 0;
      this.master.connect(this.context.destination);
      this.unlocked = true;
      this.ambient();
    } catch { this.context = null; this.master = null; }
  }

  setEnabled(value) {
    this.enabled = !!value;
    if (this.master && this.context) this.master.gain.setTargetAtTime(this.enabled ? this.volume : 0, this.context.currentTime, 0.04);
  }

  setVolume(value) {
    this.volume = Math.max(0, Math.min(1, Number(value) || 0));
    if (this.master && this.context) this.master.gain.setTargetAtTime(this.enabled ? this.volume : 0, this.context.currentTime, 0.04);
  }

  tone(frequency, duration = 0.12, type = 'sine', gain = 0.12) {
    if (!this.enabled || !this.context || !this.master) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + 0.018);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(envelope);
    envelope.connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.025);
  }

  ambient() {
    if (!this.context || !this.master || this.ambientStarted) return;
    this.ambientStarted = true;
    const buffer = this.context.createBuffer(1, this.context.sampleRate * 2, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.12;
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    source.buffer = buffer;
    source.loop = true;
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    gain.gain.value = 0.018;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start();
    this.ambientSource = source;
  }

  event(name) {
    const sounds = {
      discover: [660, 880],
      evolve: [440, 660, 990],
      consume: [180, 240],
      death: [220, 110],
      click: [520],
    };
    const notes = sounds[name] || sounds.click;
    notes.forEach((note, index) => setTimeout(() => this.tone(note, name === 'death' ? 0.32 : 0.1, 'sine', 0.075), index * 85));
  }
}
