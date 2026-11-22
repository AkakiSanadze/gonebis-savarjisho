(function (global) {
  "use strict";

  let ctx = null;

  function getContext() {
    if (!ctx) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (AudioCtx) {
        ctx = new AudioCtx();
      }
    }
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function playTone(freq, duration, type, volume, delay) {
    const audio = getContext();
    if (!audio) return;
    const now = audio.currentTime + (delay || 0);
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume || 0.1, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function vibrate(pattern, enabled) {
    if (!enabled) return;
    if (navigator.vibrate) {
      try {
        navigator.vibrate(pattern);
      } catch (e) {}
    }
  }

  global.GoniAudio = {
    playTap: function (soundOn, hapticsOn) {
      vibrate(10, hapticsOn);
      if (!soundOn) return;
      playTone(520, 0.05, "sine", 0.05, 0);
    },
    playCorrect: function (soundOn, hapticsOn) {
      vibrate([18, 25, 22], hapticsOn);
      if (!soundOn) return;
      playTone(523.25, 0.12, "triangle", 0.11, 0);
      playTone(659.25, 0.18, "triangle", 0.12, 0.09);
    },
    playWrong: function (soundOn, hapticsOn) {
      vibrate([45, 30, 45], hapticsOn);
      if (!soundOn) return;
      playTone(260, 0.16, "sine", 0.09, 0);
      playTone(210, 0.22, "sine", 0.08, 0.1);
    },
    playComplete: function (soundOn, hapticsOn) {
      vibrate([25, 35, 35], hapticsOn);
      if (!soundOn) return;
      playTone(523.25, 0.12, "triangle", 0.1, 0);
      playTone(659.25, 0.12, "triangle", 0.1, 0.1);
      playTone(783.99, 0.22, "triangle", 0.12, 0.2);
      playTone(1046.5, 0.3, "triangle", 0.11, 0.32);
    }
  };
})(window);
