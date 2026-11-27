// Synthesised sound: no audio files, everything is built with WebAudio.
// Engine drone follows RPM, wind rush follows airspeed, and the chimes,
// thumps and warnings are short oscillator envelopes. Silent until the
// pilot first interacts, as browsers require.
export function createAudio() {
  let ctx = null;
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let windGain = null;
  let windFilter = null;
  let master = null;
  let started = false;

  function ensure() {
    if (started) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);

      // Engine: two detuned saws through a lowpass, pitch with throttle.
      engineOsc1 = ctx.createOscillator();
      engineOsc1.type = 'sawtooth';
      engineOsc1.frequency.value = 62;
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'sawtooth';
      engineOsc2.frequency.value = 93;
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0.0;
      engineOsc1.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc1.start();
      engineOsc2.start();

      // Wind: looped noise through a bandpass, louder and brighter faster.
      const noiseLen = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;
      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 500;
      windFilter.Q.value = 0.6;
      windGain = ctx.createGain();
      windGain.gain.value = 0.0;
      noise.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      noise.start();

      started = true;
      return true;
    } catch {
      return false;
    }
  }

  // One short tone: frequency, duration, shape, volume and slide.
  function blip(freq, dur, type, vol, slideTo) {
    if (!started) return;
    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol || 0.25, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    } catch { /* audio is decoration, never fatal */ }
  }

  return {
    // Call from any user gesture (click / key) to unlock the context.
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    // Per-frame: throttle 0..1, speed m/s, stalled flag.
    update(throttle, speed, stalled) {
      if (!started) return;
      try {
        const rpm = 62 + throttle * 58;
        engineOsc1.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.08);
        engineOsc2.frequency.setTargetAtTime(rpm * 1.5, ctx.currentTime, 0.08);
        engineFilter.frequency.setTargetAtTime(320 + throttle * 700, ctx.currentTime, 0.1);
        engineGain.gain.setTargetAtTime(0.05 + throttle * 0.075, ctx.currentTime, 0.1);
        const wind = Math.min(1, speed / 68);
        windGain.gain.setTargetAtTime(wind * wind * 0.16, ctx.currentTime, 0.12);
        windFilter.frequency.setTargetAtTime(320 + wind * 900, ctx.currentTime, 0.12);
        if (stalled) engineGain.gain.setTargetAtTime(0.02, ctx.currentTime, 0.1);
      } catch { /* ignore */ }
    },
    ring() {
      blip(660, 0.16, 'sine', 0.3);
      setTimeout(() => blip(990, 0.28, 'sine', 0.3), 90);
    },
    drop() { blip(220, 0.2, 'triangle', 0.3, 110); },
    touchdown() {
      blip(180, 0.12, 'triangle', 0.35, 90);
      setTimeout(() => blip(120, 0.2, 'sine', 0.25), 80);
    },
    crash() {
      blip(140, 0.5, 'sawtooth', 0.4, 40);
      blip(70, 0.7, 'square', 0.25, 30);
    },
    warning() { blip(880, 0.12, 'square', 0.12); },
    finished() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.3, 'sine', 0.28), i * 120));
    },
  };
}
