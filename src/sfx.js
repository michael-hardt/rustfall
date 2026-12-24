// ============================================================================
// Tiny procedural sound effects (WebAudio, no files)
// ============================================================================
const SFX = {
  ctx: null, vol: 0.5, last: {},
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.master = this.ctx.createGain(); this.master.gain.value = this.vol; this.master.connect(this.ctx.destination); } catch (e) { }
  },
  setVol(v) { this.vol = v; if (this.master) this.master.gain.value = v; },
  tone(type, f0, f1, dur, gain, delay = 0) {
    const a = this.ctx, t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  },
  noise(dur, gain, freq, delay = 0) {
    const a = this.ctx, t = a.currentTime + delay;
    if (!this.nbuf) { this.nbuf = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = this.nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = this.nbuf; f.type = 'lowpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  },
  howl(delay) { // wolf howl: rising then falling sine with vibrato
    const a = this.ctx, t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain(), lfo = a.createOscillator(), lg = a.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(380, t); o.frequency.linearRampToValueAtTime(620, t + 0.6); o.frequency.linearRampToValueAtTime(560, t + 1.8); o.frequency.linearRampToValueAtTime(420, t + 2.4);
    lfo.frequency.value = 5; lg.gain.value = 8; lfo.connect(lg); lg.connect(o.frequency);
    g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.12, t + 0.4); g.gain.linearRampToValueAtTime(0.09, t + 1.8); g.gain.exponentialRampToValueAtTime(0.001, t + 2.5);
    o.connect(g); g.connect(this.master); o.start(t); lfo.start(t); o.stop(t + 2.6); lfo.stop(t + 2.6);
  },
  sweep(dur, gain, f0, f1, delay = 0, q = 1.5) { // band-passed noise sweep (wind, whoosh, splash)
    const a = this.ctx, t = a.currentTime + delay;
    if (!this.nbuf) this.noise(0.001, 0.0001, 100);
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = this.nbuf; s.loop = true; f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur + 0.05);
  },
  classSound(name, g) {
    switch (name) {
      // professions
      // dogs: a beagle bay, a happy whine, sniffing, a hurt yelp
      case 'bark': this.tone('sawtooth', 520, 330, 0.12, 0.18 * g); this.tone('square', 260, 200, 0.1, 0.06 * g); this.tone('sawtooth', 560, 360, 0.14, 0.15 * g, 0.18); break;
      case 'happy': this.tone('sine', 900, 1300, 0.18, 0.08 * g); this.tone('sine', 1100, 1500, 0.15, 0.06 * g, 0.16); break;
      case 'whine': this.tone('sine', 1300, 800, 0.5, 0.08 * g); this.tone('sine', 1200, 900, 0.4, 0.05 * g, 0.5); break;
      case 'sniff': for (let k = 0; k < 4; k++) this.sweep(0.08, 0.12 * g, 3000, 5000, k * 0.11, 2); break;
      case 'thunder': this.noise(0.25, 0.5 * g, 1800); this.sweep(2.6, 0.55 * g, 260, 40, 0.15, 0.8); this.tone('sine', 55, 35, 1.8, 0.25 * g, 0.1); break;
      case 'ting': this.tone('sine', 2200, 2600, 0.18, 0.12 * g); this.tone('sine', 3300, 3300, 0.12, 0.05 * g, 0.03); break;
      case 'crit': this.tone('triangle', 1400, 700, 0.12, 0.25 * g); this.noise(0.12, 0.4 * g, 6000); this.tone('sine', 2600, 3200, 0.25, 0.1 * g, 0.05); break;
      case 'discover': [660, 880, 1100, 1320].forEach((f, i) => this.tone('sine', f, f, 0.25, 0.08 * g, i * 0.07)); break;
      case 'splash': this.sweep(0.35, 0.35 * g, 1800, 400, 0, 1); this.noise(0.25, 0.2 * g, 3000); break;
      case 'cast': this.sweep(0.4, 0.2 * g, 400, 2400, 0, 3); this.tone('sine', 1200, 300, 0.4, 0.04 * g, 0.1); break;
      case 'nibble': this.noise(0.06, 0.15 * g, 2500); break;
      case 'bite': this.sweep(0.3, 0.5 * g, 2200, 500, 0, 1); this.tone('square', 880, 880, 0.08, 0.1 * g); this.tone('square', 1100, 1100, 0.1, 0.1 * g, 0.1); break;
      case 'reel': for (let i = 0; i < 6; i++) this.tone('square', 600, 500, 0.03, 0.04 * g, i * 0.05); break;
      case 'catch': this.sweep(0.5, 0.4 * g, 600, 2500, 0, 1); [523, 784, 1046].forEach((f, i) => this.tone('triangle', f, f, 0.2, 0.08 * g, 0.2 + i * 0.08)); break;
      case 'sizzle': this.noise(0.35, 0.12 * g, 7000); this.noise(0.25, 0.08 * g, 3500, 0.1); break;
      case 'flip': this.sweep(0.18, 0.3 * g, 500, 1500, 0, 2); this.noise(0.25, 0.25 * g, 6000, 0.12); break;
      case 'stir': this.noise(0.12, 0.15 * g, 1200); break;
      case 'ding': this.tone('sine', 1760, 1760, 0.6, 0.12 * g); this.tone('sine', 2640, 2640, 0.4, 0.05 * g); break;
      case 'fail': this.tone('sawtooth', 220, 110, 0.3, 0.08 * g); break;
      case 'flare': this.sweep(0.6, 0.45 * g, 200, 1600, 0, 0.7); this.noise(0.4, 0.3 * g, 900); break;
      case 'alert2': this.tone('square', 990, 990, 0.06, 0.08 * g); this.tone('square', 1320, 1320, 0.08, 0.08 * g, 0.08); break;
      case 'clank': this.tone('triangle', 700 + Math.random() * 400, 300, 0.15, 0.18 * g); this.noise(0.1, 0.25 * g, 3500); break;
      case 'pry': this.tone('sawtooth', 120, 260, 0.3, 0.06 * g); this.noise(0.25, 0.15 * g, 1500); break;
      case 'brace': this.noise(0.1, 0.3 * g, 800); this.tone('triangle', 200, 150, 0.15, 0.15 * g, 0.05); break;
      case 'collapse': this.noise(1.2, 0.7 * g, 500); this.tone('sine', 80, 30, 1, 0.4 * g); for (let i = 0; i < 6; i++) this.tone('triangle', 500 + Math.random() * 800, 200, 0.12, 0.12 * g, 0.1 + i * 0.12); break;
      // summoning: a swelling choir-like drone that rises over the channel
      case 'summon':
        [110, 165, 220, 277].forEach((f, i) => this.tone('sine', f, f * 1.5, 3.2, 0.05 * g, i * 0.05));
        this.tone('triangle', 55, 82, 3.2, 0.1 * g); this.sweep(3.2, 0.12 * g, 200, 2400, 0, 3); break;
      case 'el_earth': this.noise(1.4, 0.7 * g, 220); this.tone('sine', 70, 28, 1.2, 0.5 * g); this.noise(0.5, 0.4 * g, 900, 0.05); break;
      case 'el_fire': this.sweep(1.2, 0.5 * g, 300, 3000, 0, 0.8); this.noise(1.0, 0.45 * g, 1400); this.tone('sawtooth', 90, 40, 0.8, 0.15 * g); break;
      case 'el_water': this.sweep(0.9, 0.5 * g, 2500, 300, 0, 1.2); this.noise(0.6, 0.35 * g, 3000, 0.1); this.tone('sine', 300, 120, 0.5, 0.15 * g); break;
      case 'el_air': this.sweep(1.6, 0.45 * g, 200, 1800, 0, 2); this.sweep(1.2, 0.3 * g, 1500, 400, 0.4, 2); break;
      case 'el_storm': this.noise(0.15, 0.8 * g, 6000); this.noise(1.8, 0.6 * g, 300, 0.08); this.tone('sine', 60, 30, 1.6, 0.4 * g, 0.08); break;
      case 'pa_earth': this.noise(0.4, 0.5 * g, 300, 0.3); this.tone('sine', 80, 35, 0.35, 0.35 * g, 0.3); break;
      case 'pa_fire': this.sweep(0.35, 0.3 * g, 400, 1800, 0, 1); break;
      case 'pa_water': this.sweep(0.3, 0.25 * g, 2000, 600, 0, 1.5); break;
      case 'pa_air': this.sweep(0.2, 0.25 * g, 600, 2400, 0, 2); break;
      case 'pa_storm': this.noise(0.12, 0.35 * g, 5000); this.tone('square', 1200, 200, 0.1, 0.06 * g); break;
      case 'ps_earth': this.noise(0.5, 0.3 * g, 180); break;
      case 'ps_fire': this.sweep(0.7, 0.5 * g, 200, 2500, 0, 0.7); this.noise(0.5, 0.3 * g, 800); break;
      case 'ps_air': this.sweep(1.0, 0.45 * g, 300, 2000, 0, 2); break;
      case 'ps_storm': this.noise(0.1, 0.9 * g, 7000, 0.2); this.noise(1.2, 0.5 * g, 250, 0.25); break;
      case 'ab_bolt': this.tone('sine', 600, 1400, 0.15, 0.12 * g); this.sweep(0.25, 0.15 * g, 800, 2400); break;
      case 'ab_aimed': this.noise(0.25, 0.5 * g, 2500); this.tone('square', 160, 60, 0.15, 0.15 * g); break;
      case 'ab_mark': this.tone('sine', 880, 660, 0.3, 0.12 * g); break;
      case 'ab_snare': case 'ab_grasp': this.noise(0.5, 0.3 * g, 600, 0.2); this.tone('triangle', 200, 90, 0.3, 0.12 * g, 0.2); break;
      case 'ab_bash': this.noise(0.15, 0.5 * g, 1200); this.tone('sine', 120, 50, 0.2, 0.3 * g); break;
      case 'ab_warcry': this.tone('sawtooth', 160, 220, 0.6, 0.12 * g); this.tone('sawtooth', 120, 165, 0.6, 0.1 * g); break;
      case 'ab_wind': case 'ab_salve': case 'ab_rejuv': [523, 784, 1046].forEach((f, i) => this.tone('sine', f, f, 0.35, 0.08 * g, i * 0.07)); break;
      case 'ab_repair': for (let i = 0; i < 4; i++) this.tone('square', 900, 700, 0.04, 0.05 * g, i * 0.08); break;
      case 'ab_overclock': this.tone('sawtooth', 200, 800, 0.5, 0.08 * g); break;
      case 'ab_arc': break;
      case 'ab_avatar': this.tone('sawtooth', 55, 110, 1.4, 0.25 * g); this.noise(1.2, 0.5 * g, 300); [220, 330, 440, 660].forEach((f, i) => this.tone('sine', f, f, 1.2, 0.07 * g, i * 0.1)); break;
      case 'ab_rain': for (let i = 0; i < 10; i++) this.noise(0.08, 0.2 * g, 3000, i * 0.05); break;
      case 'ab_unbreak': this.tone('triangle', 130, 260, 0.6, 0.2 * g); this.noise(0.3, 0.3 * g, 900); break;
      case 'ab_bloom': [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone('sine', f, f, 0.5, 0.07 * g, i * 0.08)); break;
      case 'ab_overload': this.noise(0.3, 0.6 * g, 6000); this.tone('square', 1600, 100, 0.4, 0.08 * g); break;
      case 'res': this.tone('sine', 880, 1760, 0.25, 0.12 * g); this.tone('sine', 1320, 2640, 0.25, 0.06 * g, 0.05); break;
      case 'ab_bond': [392, 587, 784].forEach((f, i) => this.tone('sine', f, f * 1.01, 0.6, 0.07 * g, i * 0.06)); break;
    }
  },
  play(name, v = 1) {
    if (!this.ctx || this.ctx.state !== 'running' || v <= 0) return;
    const now = performance.now();
    if (now - (this.last[name] || 0) < 45) return;
    this.last[name] = now;
    const g = v;
    switch (name) {
      case 'chop': this.noise(0.08, 0.35 * g, 1800); this.tone('square', 180, 90, 0.06, 0.08 * g); break;
      case 'mine': this.tone('triangle', 900 + Math.random() * 300, 500, 0.07, 0.15 * g); this.noise(0.05, 0.2 * g, 4000); break;
      case 'swing': this.noise(0.12, 0.15 * g, 900); break;
      case 'shoot': this.tone('square', 900, 120, 0.09, 0.12 * g); this.noise(0.06, 0.2 * g, 3000); break;
      case 'turret': this.tone('square', 600, 100, 0.07, 0.07 * g); this.noise(0.05, 0.12 * g, 2500); break;
      case 'zap': this.tone('sawtooth', 1400, 200, 0.18, 0.08 * g); this.noise(0.15, 0.1 * g, 6000); break;
      case 'squish': this.noise(0.2, 0.25 * g, 600); this.tone('sine', 220, 60, 0.18, 0.15 * g); break;
      case 'hurt': this.tone('sawtooth', 220, 80, 0.2, 0.18); this.noise(0.12, 0.2, 1200); break;
      case 'place': this.tone('triangle', 300, 180, 0.08, 0.2); this.noise(0.06, 0.15, 800); break;
      case 'pick': this.tone('triangle', 400, 700, 0.08, 0.15); break;
      case 'boom': this.noise(0.6, 0.5, 400); this.tone('sine', 120, 30, 0.5, 0.3); break;
      case 'blip': this.tone('sine', 880, 1100, 0.05, 0.08 * g); break;
      case 'eat': for (let i = 0; i < 3; i++) this.noise(0.05, 0.2, 1500, i * 0.09); break;
      case 'mile': [523, 659, 784].forEach((f, i) => this.tone('triangle', f, f, 0.25, 0.15, i * 0.1)); break;
      case 'alert': this.tone('sine', 440, 440, 0.3, 0.12); this.tone('sine', 660, 660, 0.4, 0.1, 0.15); break;
      case 'horn': this.howl(0); this.howl(0.7); break;
      case 'win': [392, 523, 659, 784, 1046].forEach((f, i) => this.tone('triangle', f, f, 0.5, 0.15, i * 0.15)); break;
      default: this.classSound(name, g);
    }
  },
};
