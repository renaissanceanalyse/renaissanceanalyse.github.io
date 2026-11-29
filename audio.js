/* Klangerzeugung im Browser (Web Audio) – keine Audiodateien nötig */
(function (root) {
  "use strict";
  var ctx = null, master = null, voiceGains = [], wave = null, active = [];
  var VOICE_LEVEL = [0.8, 0.85, 0.85, 1.0]; // Bass etwas lauter (Handylautsprecher)
  var muted = [false, false, false, false];

  function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  /* iPhone bis iOS 16: Web Audio ist bei Lautlos-Schalter stumm. Ein stilles, laufendes
     <audio>-Element schaltet Safari in den Wiedergabe-Modus, dann klingt es trotzdem. */
  var SILENT = "data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==";
  var keepAlive = null;
  function startKeepAlive() {
    if (navigator.audioSession) return; // iOS 17+: audioSession reicht
    var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (!ios) return;
    try {
      if (!keepAlive) {
        keepAlive = document.createElement("audio");
        keepAlive.setAttribute("x-webkit-airplay", "deny");
        keepAlive.preload = "auto"; keepAlive.loop = true; keepAlive.src = SILENT;
      }
      if (keepAlive.paused) { var p = keepAlive.play(); if (p && p.catch) p.catch(function () {}); }
    } catch (e) {}
  }
  function pauseKeepAlive() { try { if (keepAlive && !keepAlive.paused) keepAlive.pause(); } catch (e) {} }

  function init() {
    if (!ctx) {
      // iOS 17+: Ton auch bei eingeschaltetem Lautlos-Schalter
      try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4;
      master = ctx.createGain(); master.gain.value = 0.9;
      master.connect(comp); comp.connect(ctx.destination);
      for (var v = 0; v < 4; v++) {
        var g = ctx.createGain(); g.gain.value = muted[v] ? 0 : VOICE_LEVEL[v]; g.connect(master); voiceGains.push(g);
      }
      // Orgel-/chorähnlicher Klang mit vielen Obertönen – so hört man auch den Bass auf kleinen Lautsprechern
      var real = new Float32Array([0, 1, 0.62, 0.42, 0.3, 0.2, 0.13, 0.08, 0.05, 0.03]);
      var imag = new Float32Array(real.length);
      wave = ctx.createPeriodicWave(real, imag);
      // altes iOS entsperren
      var b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
      s.buffer = b; s.connect(ctx.destination); s.start(0);
    }
    startKeepAlive();
    // "suspended" (noch nicht entsperrt) oder "interrupted" (iPhone nach Sperren, Anruf, App-Wechsel)
    if (ctx.state !== "running" && ctx.resume) { try { var pr = ctx.resume(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {} }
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
    osc.onended = function () { var i = active.indexOf(item); if (i >= 0) active.splice(i, 1); try { osc.disconnect(); g.disconnect(); } catch (e) {} };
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

  function setMuted(voice, m) {
    muted[voice] = !!m;
    if (!ctx) return;
    voiceGains[voice].gain.setTargetAtTime(m ? 0 : VOICE_LEVEL[voice], ctx.currentTime, 0.015);
  }

  /* ---------- Abspieler mit Mitlauf-Cursor ----------
     Töne werden nur ~1,5 s im Voraus geplant (schont alte Handys, Stopp wirkt sofort). */
  var run = null, LOOKAHEAD = 1.5;
  function play(opts) {
    // opts: notes [{voice, midi, start, dur}] in Schlägen, from, to, bpm, loop, onFrame(beat), onEnd(stopped)
    stop(false);
    if (!init()) return;
    var spb = 60 / opts.bpm, len = (opts.to - opts.from) * spb;
    if (len <= 0) return;
    var list = opts.notes.filter(function (n) { return n.start + n.dur > opts.from + 1e-6 && n.start < opts.to - 1e-6; })
      .sort(function (a, b) { return a.start - b.start; });
    var r = { opts: opts, raf: 0, timer: 0, idx: 0, cycle: 0, base: ctx.currentTime + 0.1 };
    run = r;
    function pump() {
      if (run !== r) return;
      var horizon = ctx.currentTime + LOOKAHEAD;
      while (true) {
        if (r.idx >= list.length) {
          if (!opts.loop || !list.length) break;
          r.idx = 0; r.cycle++;
        }
        var n = list[r.idx];
        var s = Math.max(n.start, opts.from), e = Math.min(n.start + n.dur, opts.to);
        var when = r.base + r.cycle * len + (s - opts.from) * spb;
        if (when > horizon) break;
        if (when > ctx.currentTime - 0.05) note(n.midi, Math.max(when, ctx.currentTime), (e - s) * spb - 0.015, n.voice, n.vel);
        r.idx++;
      }
    }
    pump();
    r.timer = setInterval(pump, 120);
    function frame() {
      if (run !== r) return;
      pump();
      var el = ctx.currentTime - r.base;
      if (!opts.loop && el >= len) { finish(r, false); return; }
      if (el >= 0 && opts.onFrame) opts.onFrame(opts.from + (el % len) / spb);
      r.raf = requestAnimationFrame(frame);
    }
    r.raf = requestAnimationFrame(frame);
  }
  function finish(r, stopped) {
    if (run !== r) return;
    run = null;
    cancelAnimationFrame(r.raf); clearInterval(r.timer);
    if (stopped) stopAll();
    if (r.opts.onEnd) r.opts.onEnd(stopped);
  }
  function stop(silent) {
    if (run) {
      var r = run;
      if (silent) { run = null; cancelAnimationFrame(r.raf); clearInterval(r.timer); }
      else finish(r, true);
    }
    stopAll();
  }
  function isPlaying() { return !!run; }
  function state() { return ctx ? ctx.state : "none"; }

  /* App im Hintergrund (Handy gesperrt, App gewechselt): alles anhalten */
  function suspendAll() { stop(false); pauseKeepAlive(); }

  root.Sound = {
    init: init, now: now, tone: tone, note: note, stopAll: stopAll, setMuted: setMuted,
    play: play, stop: stop, isPlaying: isPlaying, state: state, midiToFreq: midiToFreq, suspendAll: suspendAll
  };
})(this);
