/* 간단한 WebAudio 효과음 */

const AudioFX = (() => {
  let ctx = null;
  let master = null;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.08;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, duration, type = "sine", when = 0, volume = 1) {
    const c = ensure();
    if (!c) return;
    const start = c.currentTime + when;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.9 * volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  return {
    unlock() {
      ensure();
    },
    count(step = 0) {
      tone(520 + step * 40, 0.09, "triangle");
    },
    go() {
      tone(880, 0.13, "square", 0, 0.7);
    },
    success() {
      tone(660, 0.1, "triangle", 0, 0.8);
      tone(990, 0.14, "triangle", 0.08, 0.7);
    },
    fail() {
      tone(180, 0.18, "sawtooth", 0, 0.55);
      tone(120, 0.22, "sawtooth", 0.1, 0.45);
    },
    throw() {
      tone(300, 0.06, "square", 0, 0.5);
      tone(420, 0.08, "square", 0.06, 0.4);
    },
    hit() {
      tone(240, 0.07, "square", 0, 0.8);
      tone(720, 0.12, "triangle", 0.03, 0.6);
    },
    miss() {
      tone(160, 0.16, "sine", 0, 0.5);
    },
  };
})();
