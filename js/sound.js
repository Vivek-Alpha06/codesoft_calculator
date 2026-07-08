/**
 * sound.js
 * Tiny synthesized-audio engine built on the Web Audio API so the project
 * ships with zero binary sound assets while still offering tactile feedback.
 * All sounds are generated on the fly (click, power on/off, toggle, error).
 */
(function (global) {
  'use strict';

  let ctx = null;
  let muted = false;

  function ensureCtx() {
    if (!ctx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    // Browsers suspend audio until a user gesture; resume on demand.
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  /** Play a short shaped tone. */
  function tone({ freq = 440, dur = 0.06, type = 'sine', gain = 0.08, sweep = 0 }) {
    if (muted) return;
    const ac = ensureCtx();
    if (!ac) return;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (sweep) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(1, freq + sweep), ac.currentTime + dur
      );
    }
    g.gain.setValueAtTime(0.0001, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(gain, ac.currentTime + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    osc.connect(g).connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur + 0.02);
  }

  const sounds = {
    click: () => tone({ freq: 320, dur: 0.045, type: 'triangle', gain: 0.05, sweep: -80 }),
    equals: () => tone({ freq: 520, dur: 0.09, type: 'sine', gain: 0.06, sweep: 120 }),
    toggle: () => tone({ freq: 660, dur: 0.05, type: 'square', gain: 0.03 }),
    error: () => { tone({ freq: 180, dur: 0.14, type: 'sawtooth', gain: 0.06 }); },
    powerOn: () => {
      tone({ freq: 220, dur: 0.18, type: 'sine', gain: 0.05, sweep: 400 });
      setTimeout(() => tone({ freq: 660, dur: 0.12, type: 'sine', gain: 0.04 }), 120);
    },
    powerOff: () => tone({ freq: 440, dur: 0.2, type: 'sine', gain: 0.05, sweep: -360 }),
  };

  function play(name) {
    if (sounds[name]) sounds[name]();
  }

  function setMuted(v) { muted = !!v; }
  function isMuted() { return muted; }

  global.Sound = { play, setMuted, isMuted };
})(window);
