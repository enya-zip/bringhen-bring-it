// Procedural audio: a cheerful chiptune loop + SFX, all via WebAudio.
// No external files; respects music/sfx on-off and volume.
export class Sound {
  constructor() {
    this.ctx = null;
    this.musicOn = true;
    this.sfxOn = true;
    this.musicVol = 0.5;
    this.sfxVol = 0.7;
    this.musicTimer = null;
    this.step = 0;
    this.masterMusic = null;
    this.started = false;
  }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.masterMusic = this.ctx.createGain();
      this.masterMusic.gain.value = this.musicVol;
      this.masterMusic.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
  }
  // ---- SFX ----
  blip(freq, dur, type = "square", vol = 1, slideTo = null) {
    if (!this.sfxOn) return;
    this.ensure();
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(this.sfxVol * vol * 0.3, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  move() { this.blip(220, 0.05, "square", 0.5); }
  rotate() { this.blip(330, 0.06, "square", 0.5); }
  lock() { this.blip(160, 0.08, "triangle", 0.7); }
  hold() { this.blip(440, 0.08, "sine", 0.6); }
  hard() { this.blip(120, 0.12, "sawtooth", 0.6, 60); }
  clear(n) {
    const notes = [523, 659, 784, 1046];
    for (let i = 0; i < Math.min(n + 1, 4); i++) {
      setTimeout(() => this.blip(notes[i], 0.16, "square", 0.8), i * 60);
    }
  }
  levelup() {
    [523, 659, 784, 1046, 1318].forEach((f, i) =>
      setTimeout(() => this.blip(f, 0.12, "square", 0.7), i * 70));
  }
  gameover() {
    [440, 392, 349, 294, 220].forEach((f, i) =>
      setTimeout(() => this.blip(f, 0.22, "triangle", 0.7), i * 130));
  }
  ui() { this.blip(523, 0.07, "square", 0.6); }

  // ---- Music: simple looping arpeggio bassline (Korobeiniki-inspired cadence, original) ----
  melody() {
    // scale degrees in a minor-ish cheerful loop (Hz)
    return [
      659, 494, 523, 587, 523, 494, 440, 440, 523, 659, 587, 523, 494, 523, 587, 659,
      523, 440, 440, 0, 587, 698, 880, 784, 698, 659, 523, 659, 587, 523, 494, 494,
    ];
  }
  startMusic() {
    if (!this.musicOn) return;
    this.ensure();
    if (this.musicTimer) return;
    const seq = this.melody();
    const bpm = 150, beat = 60 / bpm / 2; // eighth notes
    const playStep = () => {
      if (!this.musicOn) { this.stopMusic(); return; }
      const f = seq[this.step % seq.length];
      const bassNote = [165, 165, 196, 220][Math.floor(this.step / 8) % 4];
      const t = this.ctx.currentTime;
      if (f > 0) {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = "square"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + beat * 0.9);
        o.connect(g); g.connect(this.masterMusic);
        o.start(t); o.stop(t + beat);
      }
      // bass every 2 steps
      if (this.step % 2 === 0) {
        const bo = this.ctx.createOscillator(), bg = this.ctx.createGain();
        bo.type = "triangle"; bo.frequency.value = bassNote;
        bg.gain.setValueAtTime(0.0001, t);
        bg.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
        bg.gain.exponentialRampToValueAtTime(0.0001, t + beat * 1.8);
        bo.connect(bg); bg.connect(this.masterMusic);
        bo.start(t); bo.stop(t + beat * 2);
      }
      this.step++;
    };
    this.musicTimer = setInterval(playStep, beat * 1000);
  }
  stopMusic() {
    if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; }
  }
  setMusicOn(v) {
    this.musicOn = v;
    if (v) this.startMusic(); else this.stopMusic();
  }
  setSfxOn(v) { this.sfxOn = v; }
  setMusicVol(v) { this.musicVol = v; if (this.masterMusic) this.masterMusic.gain.value = v; }
  setSfxVol(v) { this.sfxVol = v; }
}
