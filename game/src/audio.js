// Synthesised sound: no audio files. A sawtooth engine whose pitch follows speed,
// filtered noise for skids, and short beeps for the countdown, checkpoints and the
// finish fanfare. Everything is guarded so a page without a user gesture (or a
// headless screenshot run) simply stays silent.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let noiseGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 1400;
      noiseGain = ctx.createGain();
      noiseGain.gain.value = 0;
      noise.connect(noiseFilter).connect(noiseGain).connect(ctx.destination);
      noise.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, when, dur, vol) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime + when);
    gain.gain.linearRampToValueAtTime(vol, ctx.currentTime + when + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + when + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + dur + 0.05);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    engine(speed, nitro, racing) {
      if (!ctx || muted || !engineGain) return;
      const target = racing ? 0.05 + (speed / 760) * 0.075 + (nitro ? 0.03 : 0) : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(52 + (speed / 760) * 165 + (nitro ? 28 : 0), ctx.currentTime, 0.06);
    },
    skid(amount) {
      if (!ctx || muted || !noiseGain) return;
      noiseGain.gain.setTargetAtTime(amount * 0.05, ctx.currentTime, 0.05);
    },
    count(final) {
      if (!ensure()) return;
      beep(final ? 880 : 440, 0, final ? 0.5 : 0.16, 0.16);
    },
    checkpoint() {
      if (!ensure()) return;
      beep(660, 0, 0.1, 0.1);
      beep(990, 0.08, 0.14, 0.1);
    },
    lap() {
      if (!ensure()) return;
      beep(523, 0, 0.12, 0.12);
      beep(659, 0.1, 0.12, 0.12);
      beep(784, 0.2, 0.22, 0.12);
    },
    finish() {
      if (!ensure()) return;
      [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.14, 0.3, 0.14));
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (noiseGain) noiseGain.gain.value = 0;
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
