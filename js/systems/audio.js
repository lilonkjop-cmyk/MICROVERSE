export class AudioManager {
  constructor({ enabled = true, volume = 0.35 } = {}) {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
    this.context = null;
    this.master = null;
    this.lastCue = 0;
  }

  async unlock() {
    if (!this.enabled) return;
    const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioContext) return;
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.context.destination);
    }
    if (this.context.state === 'suspended') await this.context.resume();
  }

  setEnabled(value) { this.enabled = !!value; if (this.master) this.master.gain.setTargetAtTime(this.enabled ? this.volume : 0, this.context.currentTime, 0.04); }
  setVolume(value) { this.volume = Math.max(0, Math.min(1, Number(value) || 0)); if (this.master) this.master.gain.setTargetAtTime(this.enabled ? this.volume : 0, this.context.currentTime, 0.04); }

  cue(kind = 'discover') {
    if (!this.enabled || !this.context || !this.master) return;
    const now = this.context.currentTime;
    if (now - this.lastCue < 0.12) return;
    this.lastCue = now;
    const presets = { discover: [660, 990, 0.18], evolve: [420, 760, 0.24], consume: [180, 260, 0.09], death: [220, 90, 0.4] };
    const [from,to,duration] = presets[kind] || presets.discover;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(35,to), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain); gain.connect(this.master);
    osc.start(now); osc.stop(now + duration + 0.02);
  }
}
