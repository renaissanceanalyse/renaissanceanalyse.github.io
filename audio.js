/* Klangerzeugung im Browser (Web Audio) – keine Audiodateien nötig */
(function (root) {
  "use strict";
  var ctx = null, master = null, voiceGains = [], wave = null, active = [];
  var VOICE_LEVEL = [0.8, 0.85, 0.85, 1.0]; // Bass etwas lauter (Handylautsprecher)

  function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function init() {
    if (!ctx) {
      // iOS: Ton auch bei eingeschaltetem Lautlos-Schalter (Safari 17+)
      try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4;
      master = ctx.createGain(); master.gain.value = 0.9;
      master.connect(comp); comp.connect(ctx.destination);
      for (var v = 0; v < 4; v++) {
        var g = ctx.createGain(); g.gain.value = VOICE_LEVEL[v]; g.connect(master); voiceGains.push(g);
      }
      // Orgel-/Chorähnlicher Klang mit vielen Obertönen – so hört man auch den Bass auf kleinen Lautsprechern
      var real = new Float32Array([0, 1, 0.62, 0.42, 0.3, 0.2, 0.13, 0.08, 0.05, 0.03]);
      var imag = new Float32Array(real.length);
      wave = ctx.createPeriodicWave(real, imag);
      // altes iOS entsperren
      var b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
      s.buffer = b; s.connect(ctx.destination); s.start(0);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function now() { return ctx ? ctx.currentTime : 0; }

  /* Einen Ton planen. freq in Hz, when/dur in Sekunden (AudioContext-Zeit) */
  function tone(freq, when, dur, voice, vel) {
    if (!ctx) return;
    vel = vel == null ? 0.16 : vel;
    var osc = ctx.createOscillator();
    osc.setPeriodicWave(wave);
    osc.frequency.value = freq;
    var g = ctx.createGain();
    var a = 0.035, r = 0.09;
    var end = when + Math.max(dur, 0.08);
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(vel, when + a);
    g.gain.setValueAtTime(vel * 0.92, Math.max(when + a, end - r));
    g.gain.linearRampToValueAtTime(0, end);
    osc.connect(g); g.connect(voiceGains[voice] || master);
    osc.start(when); osc.stop(end + 0.05);
    var item = { osc: osc, g: g, end: end };
    active.push(item);
    osc.onended = function () { var i = active.indexOf(item); if (i >= 0) active.splice(i, 1); g.disconnect(); };
  }

  function note(midi, when, dur, voice, vel) { tone(midiToFreq(midi), when, dur, voice, vel); }

  function stopAll() {
    if (!ctx) return;
    var t = ctx.currentTime;
    active.slice().forEach(function (it) {
      try {
        it.g.gain.cancelScheduledValues(t);
        it.g.gain.setValueAtTime(it.g.gain.value, t);
        it.g.gain.linearRampToValueAtTime(0, t + 0.04);
        it.osc.stop(t + 0.06);
      } catch (e) {}
    });
    active = [];
  }

  function setMuted(voice, muted) {
    if (!ctx) return;
    voiceGains[voice].gain.setTargetAtTime(muted ? 0 : VOICE_LEVEL[voice], ctx.currentTime, 0.015);
  }

  /* ---------- Abspieler mit Mitlauf-Cursor ---------- */
  var run = null;
  function play(opts) {
    // opts: notes [{voice, midi, start, dur}] in Schlägen, from, to, bpm, loop, onFrame(beat), onEnd()
    stop(true);
    if (!init()) return;
    var spb = 60 / opts.bpm;
    var r = { opts: opts, raf: 0 };
    run = r;
    function schedule() {
      r.t0 = ctx.currentTime + 0.08;
      opts.notes.forEach(function (n) {
        var s = Math.max(n.start, opts.from), e = Math.min(n.start + n.dur, opts.to);
        if (e - s < 1e-6) return;
        note(n.midi, r.t0 + (s - opts.from) * spb, (e - s) * spb - 0.015, n.voice, n.vel);
      });
    }
    schedule();
    function frame() {
      if (run !== r) return;
      var beat = opts.from + (ctx.currentTime - r.t0) / spb;
      if (beat >= opts.to) {
        if (opts.loop) { schedule(); beat = opts.from; }
        else { run = null; if (opts.onEnd) opts.onEnd(); return; }
      }
      if (opts.onFrame && beat >= opts.from) opts.onFrame(beat);
      r.raf = requestAnimationFrame(frame);
    }
    r.raf = requestAnimationFrame(frame);
  }
  function stop(silent) {
    if (run) { cancelAnimationFrame(run.raf); var r = run; run = null; if (!silent && r.opts.onEnd) r.opts.onEnd(true); }
    stopAll();
  }
  function isPlaying() { return !!run; }

  root.Sound = {
    init: init, now: now, tone: tone, note: note, stopAll: stopAll, setMuted: setMuted,
    play: play, stop: stop, isPlaying: isPlaying, midiToFreq: midiToFreq
  };
})(this);
