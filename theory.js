/* Musiktheorie: Notentext einlesen, Klänge bilden, Intervalle bestimmen */
(function (root) {
  "use strict";

  var LETTERS = "CDEFGAB";
  var LETTER_SEMIS = [0, 2, 4, 5, 7, 9, 11];
  var DE_NAMES = { C: "c", D: "d", E: "e", F: "f", G: "g", A: "a", B: "h" };

  function parsePitch(str) {
    var m = /^([A-G])(#|b)?(\d)$/.exec(str);
    if (!m) throw new Error("Unbekannter Ton: " + str);
    var li = LETTERS.indexOf(m[1]);
    var acc = m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0;
    var oct = parseInt(m[3], 10);
    return {
      letter: m[1], acc: acc, oct: oct,
      dia: oct * 7 + li,                                  // diatonische Stufe
      midi: 12 * (oct + 1) + LETTER_SEMIS[li] + acc
    };
  }

  /* Deutscher Tonname in Helmholtz-Schreibweise: G, c, c′, c″ */
  function germanName(p) {
    var base = DE_NAMES[p.letter];
    if (p.acc === 1) base = p.letter === "B" ? "his" : base + "is";
    if (p.acc === -1) base = p.letter === "B" ? "b" : (p.letter === "E" || p.letter === "A") ? base + "s" : base + "es";
    if (p.oct <= 2) return base.charAt(0).toUpperCase() + base.slice(1) + (p.oct === 1 ? "₁" : "");
    if (p.oct === 3) return base;
    return base + (p.oct === 4 ? "′" : p.oct === 5 ? "″" : "‴");
  }

  function parseScore(score) {
    var B = score.beatsPerMeasure;
    score.voices.forEach(function (v, vi) {
      v.index = vi;
      var bars = v.music.trim().split("|").map(function (s) { return s.trim(); });
      if (bars.length !== score.measures) {
        console.error(v.name + ": " + bars.length + " Takte statt " + score.measures);
      }
      var events = [];
      bars.forEach(function (bar, mi) {
        var t = mi * B, sum = 0;
        bar.split(/\s+/).filter(Boolean).forEach(function (tok) {
          var parts = tok.split(":");
          var pitch = parts[0];
          var durStr = parts[1];
          var tie = /~$/.test(durStr);
          var dur = parseFloat(durStr.replace("~", ""));
          var ev = { voice: vi, start: t, dur: dur, measure: mi + 1, tieNext: tie, syl: parts[2] || "" };
          if (pitch === "r") ev.rest = true;
          else { ev.pitch = parsePitch(pitch); ev.name = pitch; }
          events.push(ev);
          t += dur; sum += dur;
        });
        if (Math.abs(sum - B) > 1e-6) console.error(v.name + " Takt " + (mi + 1) + ": Summe " + sum);
      });
      // Haltebögen markieren
      for (var i = 0; i < events.length; i++) {
        if (events[i].tieNext && events[i + 1] && !events[i + 1].rest) events[i + 1].tiedFrom = true;
      }
      v.events = events;
    });
    score.totalBeats = score.measures * B;
    score.slices = buildSlices(score);
    return score;
  }

  /* Ein "Klang" beginnt immer dann, wenn sich in irgendeiner Stimme etwas ändert */
  function buildSlices(score) {
    var times = {};
    score.voices.forEach(function (v) {
      v.events.forEach(function (e) { times[e.start.toFixed(3)] = e.start; });
    });
    var list = Object.keys(times).map(function (k) { return times[k]; }).sort(function (a, b) { return a - b; });
    var slices = [];
    list.forEach(function (t, i) {
      var end = i + 1 < list.length ? list[i + 1] : score.totalBeats;
      var notes = soundingAt(score, t);
      slices.push({ index: slices.length, start: t, end: end, notes: notes });
    });
    // gleiche aufeinanderfolgende Klänge (nur Pausen-Wechsel) bleiben getrennt, das ist ok
    return slices;
  }

  function soundingAt(score, t) {
    var res = [];
    score.voices.forEach(function (v) {
      for (var i = 0; i < v.events.length; i++) {
        var e = v.events[i];
        if (e.start <= t + 1e-6 && t < e.start + e.dur - 1e-6) {
          if (!e.rest) res.push({ voice: v.index, pitch: e.pitch, event: e, struck: Math.abs(e.start - t) < 1e-6 && !e.tiedFrom });
          break;
        }
      }
    });
    return res;
  }

  var SIMPLE_NAMES = ["Prime", "Sekunde", "Terz", "Quarte", "Quinte", "Sexte", "Septime"];
  var COMPOUND_NAMES = { 7: "Oktave", 8: "None", 9: "Dezime", 10: "Undezime", 11: "Duodezime", 12: "Tredezime", 13: "Quartdezime", 14: "Doppeloktave", 16: "Doppeloktave + Terz" };

  /* Intervall zwischen zwei Tönen (tief, hoch) */
  function interval(lo, hi, opts) {
    opts = opts || {};
    if (hi.midi < lo.midi || (hi.midi === lo.midi && hi.dia < lo.dia)) { var x = lo; lo = hi; hi = x; }
    var steps = hi.dia - lo.dia;           // 0 = Prime, 2 = Terz …
    var semis = hi.midi - lo.midi;
    var simple = ((steps % 7) + 7) % 7;
    var octaves = Math.floor(steps / 7);
    var tritone = (simple === 3 || simple === 4) && ((semis % 12) + 12) % 12 === 6;
    var name;
    if (tritone) name = "Tritonus";
    else if (steps === 0) name = "Prime";
    else if (simple === 0) name = "Oktave";
    else name = SIMPLE_NAMES[simple];
    var compound = steps >= 7 ? (COMPOUND_NAMES[steps] || null) : null;

    // Bewertung nach den Regeln der Renaissance
    var cls;
    if (tritone || simple === 1 || simple === 6) cls = "diss";
    else if (simple === 2 || simple === 5) cls = "imperf";
    else if (simple === 3) cls = opts.toBass ? "diss" : "perf4";
    else cls = "perf"; // Prime, Oktave, Quinte
    return { steps: steps, semis: semis, simple: simple, octaves: octaves, name: name, compound: compound, cls: cls, tritone: tritone };
  }

  var CLS_LABEL = {
    perf: "vollkommene Konsonanz",
    imperf: "unvollkommene Konsonanz",
    diss: "Dissonanz",
    perf4: "Quarte zwischen Oberstimmen (erlaubt)"
  };

  /* Klang auswerten */
  function analyse(notes) {
    var sorted = notes.slice().sort(function (a, b) { return a.pitch.midi - b.pitch.midi || a.pitch.dia - b.pitch.dia; });
    var res = { notes: sorted, toBass: [], pairs: [], label: "", kind: "" };
    if (sorted.length === 0) { res.kind = "pause"; res.label = "Pause"; return res; }
    if (sorted.length === 1) { res.kind = "single"; res.label = "nur ein Ton"; return res; }
    var bass = sorted[0];
    for (var i = 1; i < sorted.length; i++) {
      res.toBass.push({ lo: bass, hi: sorted[i], iv: interval(bass.pitch, sorted[i].pitch, { toBass: true }) });
    }
    for (var a = 0; a < sorted.length; a++) {
      for (var b = a + 1; b < sorted.length; b++) {
        res.pairs.push({ lo: sorted[a], hi: sorted[b], iv: interval(sorted[a].pitch, sorted[b].pitch, { toBass: a === 0 }) });
      }
    }
    var hasDiss = res.toBass.some(function (x) { return x.iv.cls === "diss"; }) ||
      res.pairs.some(function (x) { return x.iv.cls === "diss"; });
    var hasImperf = res.toBass.some(function (x) { return x.iv.cls === "imperf"; });
    if (hasDiss) res.kind = "diss";
    else if (hasImperf) res.kind = "full";
    else res.kind = "empty";

    // Dreiklang erkennen
    var pcs = {};
    sorted.forEach(function (n) { pcs[((n.pitch.midi % 12) + 12) % 12] = n.pitch; });
    var keys = Object.keys(pcs).map(Number);
    var triad = null;
    keys.forEach(function (r) {
      var has = function (iv) { return pcs.hasOwnProperty((r + iv) % 12); };
      var others = keys.filter(function (k) { return k !== r; });
      var maj = others.every(function (k) { var d = (k - r + 12) % 12; return d === 4 || d === 7; }) && has(4);
      var min = others.every(function (k) { var d = (k - r + 12) % 12; return d === 3 || d === 7; }) && has(3);
      if ((maj || min) && !triad) triad = { root: pcs[r], minor: min, complete: has(7) };
    });
    if (keys.length < 3) triad = null; // zwei Tonarten (z. B. nur e–c) sind noch kein Dreiklang
    if (res.kind === "diss") res.label = "Dissonanz (Durchgang oder Vorhalt)";
    else if (triad) {
      var rn = germanName({ letter: triad.root.letter, acc: triad.root.acc, oct: 3 });
      rn = triad.minor ? rn + "-Moll" : rn.charAt(0).toUpperCase() + rn.slice(1) + "-Dur";
      res.label = "Dreiklang: " + rn;
      res.triad = triad;
    } else if (res.kind === "empty") res.label = "leerer Klang: nur Oktave/Quinte, keine Terz";
    else res.label = "Klang mit Terz/Sexte";
    return res;
  }

  /* Statistik über alle Klänge mit mindestens zwei Tönen (nach Dauer gewichtet) */
  function statistics(score) {
    var total = 0, byKind = { full: 0, empty: 0, diss: 0 }, ivCount = {};
    var total4 = 0, byKind4 = { full: 0, empty: 0, diss: 0 };
    score.slices.forEach(function (s) {
      var a = analyse(s.notes);
      s.analysis = a;
      if (s.notes.length < 2) return;
      var d = s.end - s.start;
      total += d;
      byKind[a.kind] = (byKind[a.kind] || 0) + d;
      if (s.notes.length === 4) { total4 += d; byKind4[a.kind] += d; }
      a.toBass.forEach(function (x) {
        var key = x.iv.tritone ? "Tritonus" : x.iv.simple === 0 ? (x.iv.steps === 0 ? "Prime" : "Oktave") : SIMPLE_NAMES[x.iv.simple];
        ivCount[key] = (ivCount[key] || 0) + d;
      });
    });
    return { total: total, byKind: byKind, ivCount: ivCount, total4: total4, byKind4: byKind4 };
  }

  var api = {
    parsePitch: parsePitch, germanName: germanName, parseScore: parseScore,
    soundingAt: soundingAt, interval: interval, analyse: analyse, statistics: statistics,
    CLS_LABEL: CLS_LABEL, SIMPLE_NAMES: SIMPLE_NAMES
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Theory = api;
})(this);
