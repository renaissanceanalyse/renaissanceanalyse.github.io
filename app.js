(function () {
  "use strict";

  var SC = Theory.parseScore(window.SCORE);
  var VOICES = SC.voices;
  var VKEYS = ["S", "A", "T", "B"];
  var params = new URLSearchParams(location.search);
  /* Lehrer-Modus ist abgeschaltet (wird nicht mehr gebraucht; sonst könnten Schüler per ?lehrer die Lösungen sehen).
     Wieder einschalten: params.has("lehrer") statt false. */
  var TEACHER = false;

  /* ---------------- Zustand ---------------- */
  var saved = {};
  try { saved = JSON.parse(localStorage.getItem("am-settings") || "{}"); } catch (e) {}
  var state = {
    sel: 0,
    muted: [false, false, false, false],
    loop: false,
    bpm: saved.bpm && saved.bpm !== 108 ? saved.bpm : 140, // 108 war das alte Standardtempo
    colors: saved.colors !== false,
    compound: !!saved.compound,
    tapSound: saved.tapSound !== false,
    view: "bass",
    evalOn: TEACHER,
    countKey: null,
    bassTreble: !!saved.bassTreble,
    close: false,
    tips: {},       // aufgeklappte Tipps je Station
    stPlay: null,   // Station, deren Abschnitt gerade läuft
    att: {},        // Fehlversuche je Abstand (Selbstkontrolle)
    lockUntil: 0,   // nach falscher Antwort kurz gesperrt
    fb: null        // aktuelle Rückmeldung {key, text}
  };
  function persist() {
    try {
      localStorage.setItem("am-settings", JSON.stringify({
        bpm: state.bpm, colors: state.colors, compound: state.compound, tapSound: state.tapSound, bassTreble: state.bassTreble
      }));
    } catch (e) {}
  }

  var stats = Theory.statistics(SC); // ergänzt slice.analysis
  var slices = SC.slices;

  /* Stationen: aus Link (?stationen=8.1,40.2) oder Standard. Zählzeiten in Halben (alla breve). */
  function zzBeat(m, z) { return (m - 1) * 4 + (z - 1) * 2; } // Takt + Zählzeit (Halbe) -> Viertel ab Stückbeginn
  function mkStation(o) {
    return { m1: o.takte[0], m2: o.takte[1], at: zzBeat(o.start[0], o.start[1]),
      from: (o.takte[0] - 1) * 4, to: o.takte[1] * 4, title: o.titel,
      req: o.ab ? zzBeat(o.ab[0], o.ab[1]) : (o.takte[0] - 1) * 4, task: o.aufgabe, tip: o.tipp || "", compare: !!o.vergleich };
  }
  var stations = SC.stations.map(mkStation);
  if (params.get("stationen")) {
    var raw = params.get("stationen");
    // Trennzeichen: Komma, Semikolon oder Leerzeichen; "8,1;29,1" (deutsches Komma) wird auch verstanden
    var parts = /;/.test(raw) ? raw.replace(/,/g, ".").split(/[;\s]+/) : raw.split(/[,\s]+/);
    stations = parts.filter(Boolean).map(function (x) {
      var p = x.split("."); var m = parseInt(p[0], 10), b = parseFloat(p[1] || "1");
      if (!(b >= 1 && b < 3)) b = 1; // Halbe: 1 oder 2
      return { m: m, b: b };
    }).filter(function (s) { return s.m >= 1 && s.m <= SC.measures; }).map(function (s) {
      return mkStation({ takte: [s.m, s.m], start: [s.m, s.b], titel: "Takt " + s.m + (s.b !== 1 ? ", Zählzeit " + s.b : ""), aufgabe: "Untersuchen Sie die Abstände in diesem Klang." });
    });
    if (!stations.length) stations = SC.stations.map(mkStation);
  }

  /* ---------------- Notensatz ---------------- */
  var X0 = 64, SP = 7, QW = 30, MPAD = 15, MW = 4 * QW + MPAD + 5, LEFT = X0 + 44, HEADER = 30, GAP = 66, ABOVE = 16;
  var W = LEFT + SC.measures * MW + 12;
  var H = HEADER + 4 * GAP + 12;
  function clefOf(v) { return v === 3 && state.bassTreble ? "treble8" : VOICES[v].clef; }
  /* Textzeile unter dem System: tiefer, wenn Noten weit unter die Linien reichen */
  function lyricOff(v) {
    var minPos = 0;
    VOICES[v].events.forEach(function (e) {
      if (e.rest) return;
      var p = staffPos(v, e.pitch);
      minPos = Math.min(minPos, p);
      if (e.dur < 4 && p >= 4) minPos = Math.min(minPos, p - 6.8); // Hals nach unten
    });
    return Math.max(4 * SP + 15, (8 - minPos) * SP / 2 + 12);
  }
  var scale = 1;

  function staffTop(v) { return HEADER + ABOVE + v * GAP; }
  function staffPos(v, p) {
    var c = clefOf(v);
    if (c === "bass") return p.dia - 18;          // G2 = unterste Linie
    if (c === "treble8") return p.dia + 7 - 30;   // klingt eine Oktave tiefer
    return p.dia - 30;                            // E4 = unterste Linie
  }
  function yOf(v, pos) { return staffTop(v) + (8 - pos) * SP / 2; }
  function tx(t) {
    var m = Math.floor(t / 4 + 1e-9);
    return LEFT + m * MW + MPAD + (t - m * 4) * QW;
  }
  function barX(m) { return LEFT + m * MW; } // linke Kante von Takt m+1
  function fmt(n) { return Math.round(n * 10) / 10; }

  var TREBLE_PATH = "M9.6 23.2C6.4 24.3 4.2 21.4 6.1 18.8 8 16.3 12.9 16.9 13.1 21.4 13.3 26.4 4.4 28.4 2.2 23 .2 17.4 9.2 11.7 11.1 6.3 12.4 2.4 11.6-3.6 9.7-3.8 7.7-4 6.6.2 7.1 4.2L9.7 33C10.1 36.8 5.6 38 4.6 35";
  /* kleiner weißer Schlüssel für das „B“-Kästchen links (beim Scrollen) */
  function miniClef(c) {
    if (c === "bass") return '<svg viewBox="-1 -8 21 31" width="13" height="18" aria-hidden="true"><g fill="#fff" stroke="#fff"><circle cx="2.4" cy="0" r="2.6" stroke="none"/><path d="M1 0c0-6 10-8.2 13-2.6 3 6.5-3.8 15.5-13.6 20.4" fill="none" stroke-width="2.2"/><circle cx="17.6" cy="-3.4" r="1.4" stroke="none"/><circle cx="17.6" cy="3.4" r="1.4" stroke="none"/></g></svg>';
    return '<svg viewBox="0 -6 16 55" width="9" height="20" aria-hidden="true"><path d="' + TREBLE_PATH + '" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><text x="5" y="48" font-size="10" fill="#fff" font-family="Georgia,serif">8</text></svg>';
  }
  /* Noten neu zeichnen, ohne dass die Ansicht verrutscht (die Höhe und damit der Maßstab kann sich ändern) */
  function redrawScoreKeepView() {
    var vw = scrollEl.clientWidth, mid = (scrollEl.scrollLeft + vw / 2) / scale;
    renderScore();
    scrollEl.scrollLeft = Math.max(0, mid * scale - vw / 2);
    updateLabels(); // Kästchen links und „Anfang“-Knopf sofort wieder richtig zeigen
  }
  function toggleBassClef() {
    state.bassTreble = !state.bassTreble; persist();
    redrawScoreKeepView();
    toast(state.bassTreble ? "Bassus im Violinschlüssel (klingt eine Oktave tiefer)" : "Bassus im Bassschlüssel");
  }
  function clefSvg(v) {
    var top = staffTop(v), c = clefOf(v);
    if (c === "bass") {
      var yF = top + SP; // F-Linie
      return '<g transform="translate(' + (X0 + 6) + ',0)" fill="#2b2620" stroke="#2b2620">' +
        '<circle cx="2.4" cy="' + yF + '" r="2.6" stroke="none"/>' +
        '<path d="M1 ' + yF + 'c0-6 10-8.2 13-2.6 3 6.5-3.8 15.5-13.6 20.4" fill="none" stroke-width="2"/>' +
        '<circle cx="17.6" cy="' + (yF - 3.4) + '" r="1.3" stroke="none"/><circle cx="17.6" cy="' + (yF + 3.4) + '" r="1.3" stroke="none"/></g>';
    }
    var s = '<g transform="translate(' + (X0 + 8) + ',' + top + ')"><path d="' + TREBLE_PATH + '" fill="none" stroke="#2b2620" stroke-width="1.7" stroke-linecap="round"/>';
    if (c === "treble8") s += '<text x="5.6" y="44" font-size="8" fill="#2b2620" font-family="Georgia,serif">8</text>';
    return s + "</g>";
  }

  function renderScore() {
    var out = [];
    H = staffTop(3) + lyricOff(3) + 21;
    out.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + " " + H + '" id="score-svg">');
    out.push('<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="transparent"/>');
    // markierte Stellen (Stationen)
    stations.forEach(function (st, i) {
      var x0 = barX(st.m1 - 1) + 1.5, x1 = barX(st.m2) - 1.5;
      out.push('<rect class="stband" x="' + x0 + '" y="' + (HEADER - 7) + '" width="' + (x1 - x0) + '" height="' + (4 * GAP + 9) + '" rx="5"/>');
      out.push('<text class="stlab" x="' + (barX(st.m1 - 1) + (st.m1 >= 10 ? 17 : 12)) + '" y="' + (HEADER + 4) + '">Station ' + (i + 1) + "</text>");
    });
    var selTop = staffTop(0) - 12, selBot = staffTop(3) + lyricOff(3) + 6;
    out.push('<rect id="sel" x="0" y="' + selTop + '" width="0" height="' + (selBot - selTop) + '" rx="4"/>');

    // Taktzahlen + Übersetzungen
    for (var m = 0; m < SC.measures; m++) {
      out.push('<text class="mnum" x="' + (barX(m) + 3) + '" y="' + (HEADER + 4) + '">' + (m + 1) + "</text>");
    }
    SC.translations.forEach(function (tr) {
      out.push('<text class="trans" x="' + (barX(tr[0] - 1) + 3) + '" y="12">(' + tr[1] + ")</text>");
    });

    // Klammer
    out.push('<path d="M' + (X0 + 4) + ' ' + staffTop(0) + "V" + (staffTop(3) + 4 * SP) + '" stroke="#2b2620" stroke-width="2.4"/>');

    VOICES.forEach(function (v, vi) {
      var top = staffTop(vi);
      out.push('<g class="staff">');
      for (var i = 0; i < 5; i++) out.push('<line x1="' + (X0 + 8) + '" x2="' + (W - 12) + '" y1="' + (top + i * SP) + '" y2="' + (top + i * SP) + '"/>');
      out.push("</g>");
      for (var b = 1; b <= SC.measures; b++) out.push('<line class="bar" x1="' + barX(b) + '" x2="' + barX(b) + '" y1="' + top + '" y2="' + (top + 4 * SP) + '"/>');
      out.push(clefSvg(vi));
      // Bassschlüssel antippen = Violinschlüssel (mit 8) und zurück
      if (vi === 3) out.push('<rect class="clef-tg" x="' + (X0 + 4) + '" y="' + (top - 12) + '" width="30" height="' + (4 * SP + 26) + '" fill="transparent"><title>Schlüssel wechseln</title></rect>');
      out.push('<text class="vname" x="' + (X0 - 3) + '" y="' + (top + 2 * SP + 3.5) + '" fill="var(--' + VKEYS[vi] + ')">' + v.name + "</text>");
      // Alla breve (¢): C mit senkrechtem Strich – gezählt wird in Halben
      out.push('<text x="' + (LEFT - 15) + '" y="' + (top + 2 * SP + 4.5) + '" font-size="13" font-family="Georgia,serif" font-weight="700" fill="#2b2620">C</text>' +
        '<line x1="' + (LEFT - 10.3) + '" x2="' + (LEFT - 10.3) + '" y1="' + (top + 2 * SP - 8.5) + '" y2="' + (top + 2 * SP + 8.5) + '" stroke="#2b2620" stroke-width="1.3" stroke-linecap="round"/>');
      out.push(renderVoice(vi));
    });

    // Klangband (nur Auswertung)
    out.push('<g id="band" transform="translate(0,' + (H - 9) + ')">');
    slices.forEach(function (s) {
      if (s.notes.length < 2) return;
      var x0 = tx(s.start) - 6, x1 = s.end % 4 === 0 ? barX(s.end / 4) : tx(s.end) - 6;
      out.push('<rect x="' + fmt(x0) + '" width="' + fmt(Math.max(1, x1 - x0 - .6)) + '" height="6" rx="1.5" fill="var(--' +
        (s.analysis.kind === "full" ? "imperf" : s.analysis.kind === "empty" ? "perf" : "diss") + ')"/>');
    });
    out.push("</g>");
    out.push('<line id="playhead" x1="0" x2="0" y1="' + (HEADER + 2) + '" y2="' + (HEADER + 4 * GAP) + '" visibility="hidden"/>');
    out.push("</svg>");
    document.getElementById("score-inner").innerHTML = out.join("");
    fitScore();
  }

  function renderVoice(vi) {
    var v = VOICES[vi], evs = v.events, out = [];
    var col = "var(--" + VKEYS[vi] + ")";
    // Achtelpaare für Balken
    var beamWith = {};
    for (var i = 0; i < evs.length - 1; i++) {
      var a = evs[i], b = evs[i + 1];
      if (!a.rest && !b.rest && a.dur === 0.5 && b.dur === 0.5 && Math.abs(a.start % 1) < 1e-6 && Math.abs(b.start - a.start - 0.5) < 1e-6 && !beamWith[i]) {
        beamWith[i] = i + 1; beamWith[i + 1] = i; i++;
      }
    }
    var lastSyl = null, lyOff = lyricOff(vi);
    evs.forEach(function (e, i) {
      var x = tx(e.start);
      if (e.rest) { out.push(restSvg(vi, e)); return; }
      var pos = staffPos(vi, e.pitch), y = yOf(vi, pos);
      var g = ['<g class="note" id="n' + vi + "_" + i + '" style="--vc:' + col + '">'];
      // Hilfslinien
      for (var k = -2; k >= pos; k -= 2) g.push('<line x1="' + (x - 7) + '" x2="' + (x + 7) + '" y1="' + yOf(vi, k) + '" y2="' + yOf(vi, k) + '" stroke="#5c554b" stroke-width=".9"/>');
      for (var k2 = 10; k2 <= pos; k2 += 2) g.push('<line x1="' + (x - 7) + '" x2="' + (x + 7) + '" y1="' + yOf(vi, k2) + '" y2="' + yOf(vi, k2) + '" stroke="#5c554b" stroke-width=".9"/>');
      if (e.pitch.acc) g.push('<text x="' + (x - 13) + '" y="' + (y + 4) + '" font-size="12" fill="var(--vc)">' + (e.pitch.acc > 0 ? "♯" : "♭") + '</text>');
      var filled = e.dur < 2, whole = e.dur >= 4;
      if (whole) {
        g.push(hollowHead(x, y, 5.3, 3.5, 2.7, 1.75, 0, -58));
      } else if (filled) {
        g.push('<ellipse class="head-f" cx="' + x + '" cy="' + y + '" rx="4.3" ry="3.1" transform="rotate(-22 ' + x + " " + y + ')" fill="var(--vc)"/>');
      } else {
        g.push(hollowHead(x, y, 4.4, 3.15, 3.55, 1.45, -22, -18));
      }
      // Hals, Fähnchen, Balken
      if (!whole) {
        var up;
        if (beamWith[i] != null) {
          var o = evs[beamWith[i]], op = staffPos(vi, o.pitch);
          up = (pos + op) / 2 < 4;
        } else up = pos < 4;
        var sx = up ? x + 3.9 : x - 3.9;
        var sy;
        if (beamWith[i] != null) {
          var o2 = evs[beamWith[i]], y2 = yOf(vi, staffPos(vi, o2.pitch));
          sy = up ? Math.min(y, y2) - 3.4 * SP : Math.max(y, y2) + 3.4 * SP;
          if (beamWith[i] > i) {
            var x2 = tx(o2.start) + (up ? 3.9 : -3.9);
            g.push('<path class="beam" fill="var(--vc)" d="M' + (sx - .6) + " " + (up ? sy : sy - 3) + "H" + (x2 + .6) + "v3H" + (sx - .6) + 'z"/>');
          }
        } else sy = up ? y - 3.4 * SP : y + 3.4 * SP;
        g.push('<line class="stem" x1="' + sx + '" x2="' + sx + '" y1="' + (up ? y - 1 : y + 1) + '" y2="' + sy + '" stroke="var(--vc)"/>');
        if (e.dur === 0.5 && beamWith[i] == null) {
          g.push(up ? '<path class="flag" stroke="var(--vc)" stroke-width="1.4" d="M' + sx + " " + sy + "c.5 4 6 5.5 4.6 11.5" + '"/>'
            : '<path class="flag" stroke="var(--vc)" stroke-width="1.4" d="M' + sx + " " + sy + "c.5 -4 6 -5.5 4.6 -11.5" + '"/>');
        }
      }
      // Punkt
      if (e.dur === 3 || e.dur === 1.5) {
        g.push('<circle cx="' + (x + 8) + '" cy="' + (pos % 2 === 0 ? y - SP / 2 : y) + '" r="1.35" fill="var(--vc)"/>');
      }
      // Haltebogen
      if (e.tieNext && evs[i + 1] && !evs[i + 1].rest) {
        var nx = tx(evs[i + 1].start), below = pos < 4 && !whole ? true : pos < 4;
        var ty = below ? y + 5 : y - 5, cy = below ? ty + 6 : ty - 6;
        g.push('<path class="tie" stroke="var(--vc)" stroke-width="1.1" fill="none" d="M' + (x + 4) + " " + ty + "Q" + ((x + nx) / 2) + " " + cy + " " + (nx - 4) + " " + ty + '"/>');
      }
      g.push("</g>");
      out.push(g.join(""));
      // Text
      if (e.syl) {
        var hyphen = /-$/.test(e.syl), sylTxt = e.syl.replace(/-$/, "");
        var ly = staffTop(vi) + lyOff;
        out.push('<text class="lyr" x="' + x + '" y="' + ly + '">' + sylTxt + "</text>");
        if (lastSyl && lastSyl.hyphen && x - lastSyl.x > 26) {
          out.push('<text class="lyr" x="' + ((lastSyl.x + x) / 2) + '" y="' + ly + '">-</text>');
        }
        lastSyl = { x: x, hyphen: hyphen };
      }
    });
    return out.join("");
  }

  /* Hohler Notenkopf: äußere Ellipse minus schräge innere Ellipse (durchsichtig) */
  function hollowHead(x, y, rx, ry, irx, iry, rot, irot) {
    var th = irot * Math.PI / 180, c = Math.cos(th), sn = Math.sin(th);
    var p1x = fmt2(x + irx * c), p1y = fmt2(y + irx * sn), p2x = fmt2(x - irx * c), p2y = fmt2(y - irx * sn);
    var d = "M" + (x - rx) + " " + y + "A" + rx + " " + ry + " 0 1 0 " + (x + rx) + " " + y + "A" + rx + " " + ry + " 0 1 0 " + (x - rx) + " " + y + "Z" +
      "M" + p1x + " " + p1y + "A" + irx + " " + iry + " " + irot + " 1 0 " + p2x + " " + p2y + "A" + irx + " " + iry + " " + irot + " 1 0 " + p1x + " " + p1y + "Z";
    return '<path class="head-o" fill="var(--vc)" fill-rule="evenodd" d="' + d + '"' + (rot ? ' transform="rotate(' + rot + " " + x + " " + y + ')"' : "") + "/>";
  }
  function fmt2(n) { return Math.round(n * 100) / 100; }

  function restSvg(vi, e) {
    var top = staffTop(vi), x = tx(e.start), m = Math.floor(e.start / 4);
    if (e.dur >= 4) {
      var cx = barX(m) + MW / 2;
      return '<rect x="' + (cx - 5) + '" y="' + (top + SP) + '" width="10" height="3.6" fill="#3a342d"/>';
    }
    if (e.dur >= 2) {
      return '<rect x="' + (x + QW / 2 - 5) + '" y="' + (top + 2 * SP - 3.6) + '" width="10" height="3.6" fill="#3a342d"/>';
    }
    var y = top + SP;
    return '<path d="M' + (x - 1) + " " + (y - 1) + "l3.6 4.4-3 3.4 3.8 4.6c-2.8-1.2-4.6.2-2.2 3.6" + '" fill="none" stroke="#3a342d" stroke-width="1.7" stroke-linejoin="round"/>';
  }

  var scrollEl, svgEl;
  function fitScore() {
    var wrap = document.getElementById("score-wrap");
    var h = wrap.clientHeight - 10; // Platz für Scrollbalken
    scale = h / H;
    svgEl = document.getElementById("score-svg");
    svgEl.setAttribute("height", Math.round(h));
    svgEl.setAttribute("width", Math.round(W * scale));
    var labels = document.getElementById("score-labels");
    labels.innerHTML = VOICES.map(function (v, vi) {
      var top = Math.round((staffTop(vi) + 2 * SP) * scale);
      if (vi === 3) return '<button class="lbl-clef" style="top:' + top + 'px;background:var(--B)" aria-label="Bassus: Schlüssel wechseln">' + miniClef(clefOf(3)) + "</button>";
      return '<span style="top:' + top + "px;background:var(--" + VKEYS[vi] + ')">' + v.id + "</span>";
    }).join("");
    updateLabels();
    document.body.classList.toggle("eval", state.evalOn);
    var band = document.getElementById("band");
    if (band) band.style.display = state.evalOn ? "" : "none";
    updateSelection(false);
  }

  /* Kurze Stimmkürzel links nur zeigen, wenn die ausgeschriebenen Namen weggescrollt sind */
  function updateLabels() {
    var l = document.getElementById("score-labels");
    if (!l || !scrollEl) return;
    var pos = scrollEl.scrollLeft + (follow ? follow.off : 0);
    l.classList.toggle("show", pos > 15 * scale);
    // „Anfang“-Knopf erst zeigen, wenn man ein Stück weggescrollt ist
    var b = document.getElementById("btn-start"), far = pos > Math.max(120, scrollEl.clientWidth * 0.6);
    if (b && b.classList.contains("show") !== far) { b.classList.toggle("show", far); b.tabIndex = far ? 0 : -1; }
  }
  function toStart() {
    var playing = Sound.isPlaying();
    if (playing) stopPlayback();
    select(0, { scroll: false });
    scrollEl.scrollTo({ left: 0, behavior: playing ? "auto" : "smooth" });
    if (playing) startPlayback();
  }

  /* ---------------- Auswahl ---------------- */
  var hlIds = [];
  function updateSelection(scroll) {
    var s = slices[state.sel];
    if (!s || !svgEl) return;
    var x0 = tx(s.start) - 8;
    var x1 = s.end % 4 === 0 ? barX(s.end / 4) - 2 : tx(s.end) - 8;
    var r = document.getElementById("sel");
    r.setAttribute("x", fmt(x0)); r.setAttribute("width", fmt(Math.max(8, x1 - x0)));
    hlIds.forEach(function (id) { var el = document.getElementById(id); if (el) el.classList.remove("hl"); });
    hlIds = s.notes.map(function (n) {
      var idx = VOICES[n.voice].events.indexOf(n.event);
      return "n" + n.voice + "_" + idx;
    });
    hlIds.forEach(function (id) { var el = document.getElementById(id); if (el) el.classList.add("hl"); });
    if (scroll) ensureVisible(x0, x1);
  }
  function ensureVisible(x0, x1, center) {
    var vw = scrollEl.clientWidth, sl = scrollEl.scrollLeft;
    var a = x0 * scale, b = x1 * scale;
    if (center || a < sl + 30 || b > sl + vw - 20) {
      var target = Math.max(0, a - vw * 0.3);
      if (center) scrollEl.scrollLeft = target;
      else scrollEl.scrollTo({ left: target, behavior: "smooth" });
    }
  }

  function select(i, opts) {
    opts = opts || {};
    cancelLater();
    state.sel = Math.max(0, Math.min(slices.length - 1, i));
    state.countKey = null; state.fb = null;
    try { sessionStorage.setItem("am-pos", JSON.stringify({ sel: state.sel, close: state.close })); } catch (e) {}
    updateSelection(opts.scroll !== false);
    renderPanel();
    if (opts.sound) playChord(slices[state.sel].notes, 1.5);
  }
  /* ---------------- Selbstkontrolle ---------------- */
  /* Schüler wählen den Intervallnamen; erst eine richtige Antwort zeigt ihn an. Gespeichert wird pro
     Klang (gleiche Töne = gleicher Klang, zählt also automatisch mit) und Stimmpaar. */
  var ANS = ["Prime", "Sekunde", "Terz", "Quarte", "Quinte", "Sexte", "Septime", "Oktave"];
  var solved = {};
  try { solved = JSON.parse(localStorage.getItem("am-answers") || "{}") || {}; } catch (e) {}
  function saveSolved() { try { localStorage.setItem("am-answers", JSON.stringify(solved)); } catch (e) {} }
  function sigOf(s) {
    if (!s.sig) s.sig = s.notes.map(function (n) { return n.voice + ":" + n.pitch.midi; }).sort().join(",");
    return s.sig;
  }
  function ansKey(s, v1, v2) { return sigOf(s) + "|" + Math.min(v1, v2) + "-" + Math.max(v1, v2); }
  /* richtige Antwort als Index in ANS: einfacher Name (Dezime = Terz, Doppeloktave = Oktave) */
  function ansOf(iv) { return iv.steps === 0 ? 0 : iv.simple === 0 ? 7 : iv.simple; }
  function isSolved(s, r) { return !!solved[ansKey(s, r.lo.voice, r.hi.voice)]; }
  function stationReq(si) {
    var st = stations[si];
    return slices.filter(function (x) { return x.notes.length > 1 && x.start >= st.req - 1e-6 && x.start < st.to - 1e-6; });
  }
  function stationProgress(si) {
    var seen = {}, done = 0, total = 0;
    stationReq(si).forEach(function (x) {
      x.analysis.toBass.forEach(function (r) {
        var k = ansKey(x, r.lo.voice, r.hi.voice);
        if (seen[k]) return;
        seen[k] = 1; total++; if (solved[k]) done++;
      });
    });
    return { done: done, total: total };
  }
  function chipOf(v) { return '<span class="chip" style="background:var(--' + VKEYS[v] + ')">' + VKEYS[v] + "</span>"; }
  function stationSummary(si) {
    var req = stationReq(si), lines = [];
    var pairsOf = function (x) { return x.analysis.toBass.map(function (r) { return r.lo.voice + "-" + r.hi.voice; }).join(); };
    if (req.every(function (x) { return pairsOf(x) === pairsOf(req[0]); })) {
      // immer dieselben Stimmen: pro Stimmpaar eine Zeile
      req[0].analysis.toBass.forEach(function (r0, j) {
        lines.push(chipOf(r0.lo.voice) + chipOf(r0.hi.voice) + " " + req.map(function (x) { return ANS[ansOf(x.analysis.toBass[j].iv)]; }).join(" · "));
      });
    } else {
      req.forEach(function (x) {
        lines.push("Takt " + (Math.floor(x.start / 4 + 1e-9) + 1) + ": " + x.analysis.toBass.map(function (r) {
          return chipOf(r.lo.voice) + chipOf(r.hi.voice) + " " + ANS[ansOf(r.iv)];
        }).join(" · "));
      });
    }
    return '<div class="st-sum">' + lines.map(function (l) { return "<div>" + l + "</div>"; }).join("") + "</div>";
  }
  function rowTones(r) {
    playChord([r.lo], 0.6, true); later(function () { playChord([r.hi], 0.6, true); }, 450); later(function () { playChord([r.lo, r.hi], 1.2, true); }, 950);
  }
  /* Antwortknöpfe oder „Nächster Klang“ ganz sichtbar machen (die Liste liegt oft unten am Bildschirmrand) */
  function showAns() {
    var el = document.querySelector("#panel .st-ask") || document.querySelector("#panel .next-open") || document.querySelector("#panel .ans");
    if (el) setTimeout(function () { try { el.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) { el.scrollIntoView(false); } }, 30);
  }
  /* Acht Antwortknöpfe für eine Abstandszeile (mit Rückmeldung) */
  function ansBlock(s, r, i) {
    var key = ansKey(s, r.lo.voice, r.hi.voice), at = state.att[key], fb = state.fb && state.fb.key === key ? state.fb : null;
    var wait = Date.now() < state.lockUntil;
    return '<div class="ans' + (wait ? " wait" : "") + '" role="group" aria-label="Intervall wählen" tabindex="-1">' + ANS.map(function (a2, k) {
      var tried = at && at.tried[k];
      return '<button data-act="ans" data-row="' + i + '" data-a="' + k + '"' + (tried ? ' class="no" aria-label="' + a2 + ', falsch"' : "") + (tried || wait ? " disabled" : "") + ">" + a2 + "</button>";
    }).join("") +
      (r.iv.steps > 7 && !state.close ? '<p class="ans-note">Mehr als eine Oktave: „Stimmen zusammenrücken“ macht das Zählen leichter.</p>' : "") +
      (fb ? '<p class="ans-fb">' + fb.text + "</p>" : "") + "</div>";
  }
  function firstOpenRow(s) {
    var rows = viewRows(s);
    for (var j = 0; j < rows.length; j++) if (!isSolved(s, rows[j])) return j;
    return null;
  }
  function answer(i, k) {
    if (Date.now() < state.lockUntil) return;
    if (Sound.isPlaying()) {
      // Beim Anhören des Abschnitts bleibt die Frage stehen: Antwort gilt, Wiedergabe stoppt.
      // Beim normalen Abspielen wechselt die Anzeige laufend: erst anhalten, dann bewusst antworten.
      var section = state.stPlay != null;
      stopPlayback();
      if (!section) { renderPanel(); return; }
    }
    var s = slices[state.sel], r = viewRows(s)[i];
    if (!r) return;
    var key = ansKey(s, r.lo.voice, r.hi.voice), want = ansOf(r.iv);
    var at = state.att[key] || (state.att[key] = { tried: {}, n: 0 });
    if (k === want) {
      solved[key] = 1; saveSolved(); state.fb = null;
      announce("Richtig: " + ANS[want] + ".");
      var si = stationAt(s.start), pg = si >= 0 ? stationProgress(si) : null;
      state.countKey = firstOpenRow(s);
      renderPanel();
      if (pg && pg.done >= pg.total) {
        toast("Station " + (si + 1) + " geschafft ✓");
        announce("Station " + (si + 1) + " geschafft. Alle Abstände sind bestimmt.");
        var card = document.querySelector(".st-card");
        if (card) card.scrollIntoView({ behavior: "smooth", block: "start" });
      } else if (state.countKey != null) { rowTones(viewRows(s)[state.countKey]); showAns(); }
      else showAns(); // Klang fertig: „Nächster Klang“ ins Bild holen
    } else {
      at.tried[k] = true; at.n++;
      // neutral: verrät nicht, ob die Lösung höher oder tiefer liegt
      var txt = "Noch nicht. Hören Sie noch einmal hin und zählen Sie neu ab: Der untere Ton ist 1, dann jede markierte Taste bis zum oberen Ton.";
      if (at.n >= 2) txt += '<span class="ans-map">' + ANS.map(function (x, j) { return "<span>" + (j + 1) + " " + x + "</span>"; }).join(" · ") + "</span>";
      state.fb = { key: key, text: txt };
      announce("Noch nicht richtig. Die beiden Töne erklingen noch einmal.");
      // kurz sperren und die beiden Töne noch einmal vorspielen (kein Durchklicken)
      state.lockUntil = Date.now() + 1700;
      var selNow = state.sel;
      renderPanel();
      showAns();
      rowTones(r);
      setTimeout(function () { if (state.sel === selNow && Date.now() >= state.lockUntil) renderPanel(); }, 1750);
    }
  }
  function nextOpen() {
    var s = slices[state.sel], si = stationAt(s.start);
    if (si < 0) return;
    var open = stationReq(si).filter(function (x) { return x.analysis.toBass.some(function (r) { return !isSolved(x, r); }); });
    var c = open.filter(function (x) { return x.start > s.start + 1e-6; })[0] || open[0];
    if (!c) return;
    if (Sound.isPlaying()) stopPlayback();
    select(c.index, { sound: state.tapSound });
    state.countKey = firstOpenRow(c);
    renderPanel();
    showAns();
  }

  function stationAt(beat) {
    for (var i = 0; i < stations.length; i++) if (beat >= stations[i].from - 1e-6 && beat < stations[i].to - 1e-6) return i;
    return -1;
  }
  function goStation(i) {
    var st = stations[i];
    if (Sound.isPlaying()) stopPlayback();
    state.close = true;
    select(sliceAt(st.at), { sound: true, scroll: false });
    // Bereich links mit etwas Luft zeigen – rechts neben dem „Anfang“-Knopf, wenn der Platz reicht
    var x0 = barX(st.m1 - 1) * scale, wR = (barX(st.m2) - barX(st.m1 - 1)) * scale;
    var pad = Math.max(34, Math.min(104, scrollEl.clientWidth - wR - 6));
    scrollEl.scrollTo({ left: Math.max(0, x0 - pad), behavior: "smooth" });
  }
  function lastSounding() {
    for (var i = slices.length - 1; i >= 0; i--) if (slices[i].notes.length) return i;
    return 0;
  }
  function sliceAt(t) {
    for (var i = slices.length - 1; i >= 0; i--) if (slices[i].start <= t + 1e-6) return i;
    return 0;
  }
  function step(dir) {
    var i = state.sel + dir;
    while (i >= 0 && i < slices.length && slices[i].notes.length === 0) i += dir;
    if (i < 0 || i >= slices.length) return;
    select(i, { sound: state.tapSound });
  }

  /* ---------------- Klaviatur ---------------- */
  var KB_LO = 41, KB_HI = 81; // F (große Oktave) bis a″
  var BLACK = { 1: 1, 3: 1, 6: 1, 8: 1, 10: 1 };
  function pitchFromMidiDia(midi, dia) {
    var L = "CDEFGAB", letter = L[((dia % 7) + 7) % 7], oct = Math.floor(dia / 7);
    var nat = 12 * (oct + 1) + [0, 2, 4, 5, 7, 9, 11][L.indexOf(letter)];
    return { letter: letter, oct: oct, acc: midi - nat, dia: dia, midi: midi };
  }
  function keyboardSvg(notes, opts) {
    opts = opts || {};
    var whites = [], blacks = [], x = 0, KW = 20, KH = 86, top = 18;
    for (var m = KB_LO; m <= KB_HI; m++) {
      if (BLACK[m % 12]) blacks.push({ m: m, x: x - 6 });
      else { whites.push({ m: m, x: x }); x += KW; }
    }
    var width = x, keyX = {};
    whites.forEach(function (k) { keyX[k.m] = k.x + KW / 2; });
    blacks.forEach(function (k) { keyX[k.m] = k.x + 6; });
    var byMidi = {};
    notes.forEach(function (n) { (byMidi[n.pitch.midi] = byMidi[n.pitch.midi] || []).push(n); });
    var count = opts.count; // {lo, hi} Pitches
    var countNums = {};
    if (count) {
      for (var d = count.lo.dia, k = 1; d <= count.hi.dia; d++, k++) {
        var midi;
        if (d === count.lo.dia) midi = count.lo.midi;
        else if (d === count.hi.dia) midi = count.hi.midi;
        else midi = pitchFromMidiDia(0, d); // Stammton
        if (typeof midi === "object") { var p = midi; midi = 12 * (p.oct + 1) + [0, 2, 4, 5, 7, 9, 11]["CDEFGAB".indexOf(p.letter)]; }
        countNums[midi] = k;
      }
    }
    var s = ['<svg viewBox="-1 0 ' + (width + 2) + " " + (top + KH + 4) + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Klaviatur">'];
    whites.forEach(function (k) {
      var on = byMidi[k.m];
      var inCount = countNums[k.m] != null;
      s.push('<rect x="' + k.x + '" y="' + top + '" width="' + KW + '" height="' + KH + '" rx="2.5" fill="' + (inCount ? "#fff3cf" : "#fff") + '" stroke="#9c9386" stroke-width=".9"/>');
      if (k.m % 12 === 0) s.push('<text x="' + (k.x + KW / 2) + '" y="' + (top + KH - 4) + '" font-size="9.5" text-anchor="middle" fill="#6f675c">' + Theory.germanName(pitchFromMidiDia(k.m, Math.floor(k.m / 12 - 1) * 7)) + "</text>");
    });
    blacks.forEach(function (k) {
      var inCount = countNums[k.m] != null;
      s.push('<rect x="' + k.x + '" y="' + top + '" width="12" height="' + (KH * 0.6) + '" rx="2" fill="' + (inCount ? "#b8860b" : "#2b2620") + '"/>');
    });
    // Abzählhilfe: Zahlen nur für die Lehrkraft (sonst stünde die Lösung schon da); Schüler zählen die markierten Tasten selbst
    if (opts.numbers) Object.keys(countNums).forEach(function (mm) {
      mm = +mm; var black = !!BLACK[mm % 12];
      s.push('<text x="' + keyX[mm] + '" y="' + (top + (black ? 30 : 56)) + '" font-size="' + (black ? 9 : 11) + '" font-weight="700" text-anchor="middle" fill="' + (black ? "#fff" : "#8a5a00") + '">' + countNums[mm] + "</text>");
    });
    // Töne der Stimmen
    Object.keys(byMidi).forEach(function (mm) {
      var list = byMidi[mm]; mm = +mm;
      var black = !!BLACK[mm % 12], cx = keyX[mm], cy = top + (black ? KH * 0.6 - 9 : KH - 18);
      list.forEach(function (n, j) {
        var ox = (j - (list.length - 1) / 2) * 9;
        var hs = list.length > 1 ? 6 : 7.5;
        s.push('<rect x="' + (cx + ox - hs) + '" y="' + (cy - hs) + '" width="' + (2 * hs) + '" height="' + (2 * hs) + '" rx="3" fill="var(--' + VKEYS[n.voice] + ')" stroke="#fff" stroke-width="1.4"/>');
        s.push('<text x="' + (cx + ox) + '" y="' + (cy + 3.2) + '" font-size="' + (list.length > 1 ? 8.5 : 10) + '" font-weight="700" text-anchor="middle" fill="#fff">' + VKEYS[n.voice] + "</text>");
      });
      s.push('<text x="' + cx + '" y="' + (top - 4) + '" font-size="13" font-weight="700" text-anchor="middle" fill="var(--' + VKEYS[list[0].voice] + ')" font-family="Georgia,serif">' + (opts.plain ? plainName(list[0].pitch) : Theory.germanName(list[0].pitch)) + "</text>");
    });
    s.push("</svg>");
    return s.join("");
  }

  /* ---------------- Zusammengerückt: alle Stimmen in einer Oktave ---------------- */
  /* Jede Stimme wird um ganze Oktaven verschoben, bis sie höchstens eine Oktave über dem tiefsten Ton liegt.
     Der einfache Abstand zum tiefsten Ton bleibt dabei gleich (Dezime → Terz). */
  function closeNotes(notes) {
    if (notes.length < 2) return notes.map(function (n) { return { voice: n.voice, pitch: n.pitch, event: n.event, shift: 0 }; });
    var lo = notes.slice().sort(function (a, b) { return a.pitch.midi - b.pitch.midi || a.pitch.dia - b.pitch.dia; })[0];
    return notes.map(function (n) {
      var steps = n.pitch.dia - lo.pitch.dia;
      if (n === lo || steps <= 7) return { voice: n.voice, pitch: n.pitch, event: n.event, shift: 0 };
      var r = steps % 7 || 7, k = (steps - r) / 7;
      return { voice: n.voice, pitch: pitchFromMidiDia(n.pitch.midi - 12 * k, n.pitch.dia - 7 * k), event: n.event, shift: k };
    });
  }
  /* Ganzer Takt gemeinsam um Oktaven verschoben, damit er mitten im Violinschlüssel-System liegt */
  function measureSlices(m) {
    return slices.filter(function (x) { return x.notes.length && x.start >= m * 4 - 1e-6 && x.start < m * 4 + 4 - 1e-6; });
  }
  function closeOf(s) {
    if (s.close) return s.close;
    var group = measureSlices(Math.floor(s.start / 4 + 1e-9)), lo = 1e9, hi = -1e9;
    group.forEach(function (c) {
      c.close = closeNotes(c.notes);
      c.close.forEach(function (n) { lo = Math.min(lo, n.pitch.dia - 30); hi = Math.max(hi, n.pitch.dia - 30); });
    });
    var k = Math.round((4 - (lo + hi) / 2) / 7);
    while (hi + 7 * k > 10) k--;          // höchstens a″ (Klaviatur)
    group.forEach(function (c) {
      c.close = c.close.map(function (n) {
        return { voice: n.voice, event: n.event, shift: n.shift, pitch: k ? pitchFromMidiDia(n.pitch.midi + 12 * k, n.pitch.dia + 7 * k) : n.pitch };
      });
    });
    return s.close || (s.close = closeNotes(s.notes));
  }
  function closeAnalysis(s) { if (!s.closeA) s.closeA = Theory.analyse(closeOf(s)); return s.closeA; }
  /* Zusammengerückt: Tonname ohne Oktavstriche (die Oktavlage ist ja verändert) */
  function plainName(p) { return Theory.germanName({ letter: p.letter, acc: p.acc, oct: 3 }); }
  function nn(p) { return state.close ? plainName(p) : Theory.germanName(p); }
  function viewNotes(s) { return state.close ? closeOf(s) : s.notes; }
  function viewAnalysis(s) { return state.close ? closeAnalysis(s) : s.analysis; }
  function viewRows(s) { var a = viewAnalysis(s); return state.view === "pairs" ? a.pairs : a.toBass; }

  /* Ein Klang als Notenköpfe in einem System: Sekunden und Einklänge nebeneinander,
     Hilfslinien nur so breit wie die Noten, die sie brauchen. Für Lupe und Notenband im Vergleich. */
  function chordHeads(notes, cx, ly, lpos) {
    var ns = notes.slice().sort(function (a, b) { return a.pitch.dia - b.pitch.dia || a.pitch.midi - b.pitch.midi; });
    if (!ns.length) return "";
    var prev = null, prevOff = 0, disp = ns.map(function (n) {
      var off = 0;
      if (prev !== null && n.pitch.dia === prev) off = prevOff + 1;
      else if (prev !== null && n.pitch.dia - prev === 1 && prevOff === 0) off = 1;
      prev = n.pitch.dia; prevOff = off; return off;
    });
    var maxOff = Math.max.apply(null, disp), bx = cx - maxOff * 4.3, g = [];
    var qs = ns.map(function (n) { return lpos(n.pitch); }), xs = disp.map(function (d) { return bx + d * 8.6; });
    var ledger = function (a, need) {
      var lo = 1e9, hi = -1e9;
      qs.forEach(function (q, j) { if (need(q)) { lo = Math.min(lo, xs[j]); hi = Math.max(hi, xs[j]); } });
      if (hi >= lo) g.push('<line x1="' + fmt(lo - 6.5) + '" x2="' + fmt(hi + 6.5) + '" y1="' + fmt(ly(a)) + '" y2="' + fmt(ly(a)) + '" stroke="#5c554b" stroke-width=".9"/>');
    };
    var qMin = Math.min.apply(null, qs), qMax = Math.max.apply(null, qs);
    for (var a = -2; a >= qMin; a -= 2) ledger(a, function (q) { return q <= a; });
    for (var b = 10; b <= qMax; b += 2) ledger(b, function (q) { return q >= b; });
    ns.forEach(function (n, j) {
      var y = ly(qs[j]), x = xs[j];
      if (n.pitch.acc) g.push('<text x="' + fmt(bx - 13) + '" y="' + fmt(y + 4) + '" font-size="12" fill="var(--' + VKEYS[n.voice] + ')">' + (n.pitch.acc > 0 ? "♯" : "♭") + '</text>');
      g.push('<ellipse cx="' + fmt(x) + '" cy="' + fmt(y) + '" rx="4.4" ry="3.2" transform="rotate(-22 ' + fmt(x) + " " + fmt(y) + ')" fill="var(--' + VKEYS[n.voice] + ')"/>');
    });
    return g.join("");
  }

  function lupeSvg(sel) {
    var m = Math.floor(sel.start / 4 + 1e-9);
    var cols = measureSlices(m);
    var CL = 38, CW = 36;
    function lpos(p) { return p.dia - 30; } // Violinschlüssel
    var lo = 0, hi = 8;
    cols.forEach(function (c) { closeOf(c).forEach(function (n) { var q = lpos(n.pitch); lo = Math.min(lo, q); hi = Math.max(hi, q); }); });
    var T = 8 + (hi - 8) * SP / 2 + 6;
    function ly(q) { return T + (8 - q) * SP / 2; }
    var vbW = CL + cols.length * CW + 8, vbH = ly(lo) + 22;
    var o = ['<svg viewBox="0 0 ' + vbW + " " + fmt(vbH) + '" width="' + Math.round(vbW * 1.6) + '" height="' + Math.round(vbH * 1.6) + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Takt ' + (m + 1) + ' in einem System">'];
    cols.forEach(function (c, i) {
      if (c !== sel) return;
      o.push('<rect x="' + (CL + i * CW + 3) + '" y="2" width="' + (CW - 6) + '" height="' + fmt(vbH - 4) + '" rx="5" fill="rgba(255,196,0,.22)" stroke="rgba(214,150,0,.55)" stroke-width=".8"/>');
    });
    for (var k = 0; k < 5; k++) o.push('<line x1="4" x2="' + (vbW - 4) + '" y1="' + fmt(T + k * SP) + '" y2="' + fmt(T + k * SP) + '" stroke="#8f877b" stroke-width=".8"/>');
    o.push('<line x1="' + (vbW - 4) + '" x2="' + (vbW - 4) + '" y1="' + fmt(T) + '" y2="' + fmt(T + 4 * SP) + '" stroke="#8f877b" stroke-width=".8"/>');
    o.push('<g transform="translate(8,' + fmt(T) + ')"><path d="' + TREBLE_PATH + '" fill="none" stroke="#2b2620" stroke-width="1.7" stroke-linecap="round"/></g>');
    cols.forEach(function (c, i) {
      var cx = CL + i * CW + CW / 2;
      var g = ['<g class="lcol" data-slice="' + c.index + '"><rect x="' + (cx - CW / 2) + '" y="0" width="' + CW + '" height="' + fmt(vbH) + '" fill="transparent"/>'];
      g.push(chordHeads(closeOf(c), cx, ly, lpos));
      g.push('<text x="' + cx + '" y="' + fmt(vbH - 6) + '" font-size="9.5" text-anchor="middle" fill="#6f675c">' + zzText(c.start) + "</text></g>");
      o.push(g.join(""));
    });
    o.push("</svg>");
    return o.join("");
  }

  /* ---------------- Analysefeld ---------------- */
  /* Zählzeit alla breve (in Halben): 1, 1e, 1+, 1+e, 2, 2e, 2+, 2+e */
  function zzText(t) {
    var b = t - Math.floor(t / 4 + 1e-9) * 4;
    var h = Math.floor(b / 2 + 1e-9), r = b - h * 2, s = String(h + 1);
    if (r > 1.25) return s + "+e";
    if (r > 0.75) return s + "+";
    if (r > 0.25) return s + "e";
    return s;
  }
  function ivName(iv) {
    var extra = "";
    if (iv.steps >= 7 && iv.simple !== 0 && !iv.tritone) {
      if (state.compound && iv.compound) return { main: iv.compound, sub: "= " + iv.name + " + " + (iv.octaves === 1 ? "Oktave" : iv.octaves + " Oktaven") };
      extra = iv.octaves === 1 ? "+ 1 Oktave" : "+ " + iv.octaves + " Oktaven";
    } else if (iv.simple === 0 && iv.steps >= 14) return { main: iv.steps === 14 ? "Doppeloktave" : "Oktave", sub: iv.steps === 14 ? "" : "+ " + (iv.octaves - 1) + " Oktaven" };
    else if (iv.tritone && iv.steps >= 7) extra = "+ Oktave";
    return { main: iv.name, sub: extra };
  }

  function renderPanel() {
    var s = slices[state.sel], el = document.getElementById("panel");
    var a = s.analysis;
    var m = Math.floor(s.start / 4 + 1e-9) + 1;
    var html = [];
    html.push('<div class="p-head"><div class="p-where"><b>Takt ' + m + '</b> <span class="zz">· Zählzeit ' + zzText(s.start) + "</span></div>");
    html.push('<div class="p-actions">');
    if (s.notes.length) html.push('<button class="pill primary" data-act="chord"><svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 010 7"/></svg>Klang</button>');
    if (s.notes.length > 1) html.push('<button class="pill" data-act="build">Aufbauen</button>');
    if (state.evalOn && a.kind !== "empty" && a.toBass && a.toBass.some(function (x) { return x.iv.cls === "imperf"; }))
      html.push('<button class="pill" data-act="noterz">ohne Terz/Sexte</button>');
    html.push("</div></div>");
    var si = stationAt(s.start), askHere = false;
    if (si < 0 && !state.evalOn) {
      html.push('<div class="st-bar"><span>Stationen</span>' + stations.map(function (st, i) {
        var pg = stationProgress(i), done = pg.total && pg.done >= pg.total;
        return '<button class="' + (done ? "done" : "") + '" data-act="stgo" data-go="' + i + '" aria-label="Station ' + (i + 1) + ", " + st.title + (done ? ", erledigt" : "") + '">' + (i + 1) + (done ? " ✓" : "") + "</button>";
      }).join("") + "</div>");
    }
    if (si >= 0) {
      var st = stations[si], running = state.stPlay === si; // wird beim Stoppen (endUi) zurückgesetzt
      html.push('<div class="st-card" tabindex="-1"><div class="st-top"><span class="st-num">' + (si + 1) + "</span><b>Station " + (si + 1) + " · " + st.title + "</b></div>" +
        "<p>" + st.task + "</p><div class=\"st-acts\">" +
        '<button class="pill' + (running ? " on" : "") + '" data-act="stplay" data-st="' + si + '">' + (running ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="1.5"/></svg>Stopp' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>Abschnitt anhören') + "</button>" +
        (st.tip ? '<button class="pill" data-act="sttip" data-st="' + si + '" aria-expanded="' + !!state.tips[si] + '">' + (state.tips[si] ? "Tipp ausblenden" : "Tipp") + "</button>" : "") +
        (st.compare ? '<button class="pill" data-act="stcmp">Mittelalter-Vergleich</button>' : "") +
        "</div>" + (st.tip && state.tips[si] ? '<p class="st-tip">' + st.tip + "</p>" : ""));
      if (!state.evalOn) {
        var pg = stationProgress(si);
        if (pg.total && pg.done >= pg.total) {
          html.push('<div class="st-done"><b>✓ Alle Abstände bestimmt</b>' + stationSummary(si) +
            "<p>Beschreiben Sie Auffälligkeiten und halten Sie sie für das Gespräch in der Klasse fest.</p></div>");
        } else if (pg.total) {
          html.push('<div class="st-prog"><span class="bar"><i style="width:' + Math.round(100 * pg.done / pg.total) + '%"></i></span>' +
            pg.done + " von " + pg.total + " Abständen bestimmt</div>");
          // Intervall gleich hier eingeben (nicht erst unten in der Liste suchen)
          if (s.notes.length > 1 && s.start >= st.req - 1e-6) {
            var vr = viewRows(s);
            var ai = state.countKey != null && vr[state.countKey] && !isSolved(s, vr[state.countKey]) ? state.countKey : firstOpenRow(s);
            if (ai == null) {
              html.push('<div class="next-open"><span>✓ Dieser Klang ist fertig.</span><button class="pill primary" data-act="nextopen">Nächster Klang ›</button></div>');
            } else {
              state.countKey = ai; askHere = true; // Klaviatur markiert die Tasten dieses Abstands
              var rq = vr[ai];
              html.push('<div class="st-ask"><div class="st-ask-h"><span>Abstand bestimmen:</span><span class="who">' + chipOf(rq.lo.voice) + chipOf(rq.hi.voice) + "</span>" +
                '<span>von <span class="nn">' + nn(rq.lo.pitch) + '</span> aufwärts bis <span class="nn">' + nn(rq.hi.pitch) + "</span></span></div>" +
                '<div class="kbd-in">' + keyboardSvg(viewNotes(s), { count: { lo: rq.lo.pitch, hi: rq.hi.pitch }, plain: state.close, numbers: state.evalOn }) + "</div>" +
                ansBlock(s, rq, ai) + "</div>");
            }
          } else {
            html.push('<div class="next-open"><span>Dieser Klang gehört nicht zur Aufgabe.</span><button class="pill primary" data-act="nextopen">Zum Klang der Aufgabe ›</button></div>');
          }
        }
      }
      html.push("</div>");
    }

    var count = null;
    var rows = viewRows(s);
    if (state.countKey != null && rows && rows[state.countKey]) count = { lo: rows[state.countKey].lo.pitch, hi: rows[state.countKey].hi.pitch };
    if (s.notes.length > 1 || state.close) html.push('<button class="close-tg" data-act="close" aria-pressed="' + state.close + '"><span class="sw"></span><span>Stimmen zusammenrücken<small>alle in einem System, höchstens eine Oktave über dem tiefsten Ton</small></span></button>');
    if (state.close) {
      html.push('<div class="lupe">' + lupeSvg(s) + "</div>");
      var moved = closeOf(s).filter(function (n) { return n.shift; });
      html.push('<p class="lupe-note">' + (moved.length
        ? moved.map(function (n) { return '<span class="chip" style="background:var(--' + VKEYS[n.voice] + ')">' + VKEYS[n.voice] + "</span>"; }).join("") + (moved.length === 1 ? " liegt eigentlich höher und ist" : " liegen eigentlich höher und sind") + " um Oktaven an den tiefsten Ton herangerückt. Der Abstand zum tiefsten Ton bleibt derselbe, nur ohne die Oktave dazwischen."
        : "Hier liegen schon alle Stimmen innerhalb einer Oktave.") + "</p>");
    }
    if (!askHere) html.push('<div class="kbd-wrap">' + keyboardSvg(viewNotes(s), { count: count, plain: state.close, numbers: state.evalOn }) + "</div>");

    if (s.notes.length < 2) {
      html.push('<p class="hint">' + (s.notes.length === 0 ? "Hier ist überall Pause." : "Hier singt nur eine Stimme. Gehen Sie mit den Pfeilen ‹ › weiter oder tippen Sie in den Noten auf eine Stelle, an der mehrere Stimmen gleichzeitig klingen.") + "</p>");
    } else {
      html.push('<div class="iv-head"><h3>Abstände</h3><div class="seg" role="tablist">' +
        '<button data-view="bass" class="' + (state.view === "bass" ? "on" : "") + '">zum tiefsten Ton</button>' +
        '<button data-view="pairs" class="' + (state.view === "pairs" ? "on" : "") + '">alle Paare</button></div></div>');
      html.push('<div class="iv-list">');
      rows.forEach(function (r, i) {
        var nm = ivName(r.iv), key = ansKey(s, r.lo.voice, r.hi.voice), ok = !state.evalOn && !!solved[key];
        var name = state.evalOn
          ? '<div class="name">' + nm.main + (nm.sub ? "<small>" + nm.sub + "</small>" : "") +
            (state.evalOn ? '<span class="badge ' + r.iv.cls + '">' + Theory.CLS_LABEL[r.iv.cls] + "</span>" : "") + "</div>"
          : ok ? '<div class="name okn">✓ ' + ANS[ansOf(r.iv)] + (r.iv.tritone ? "<small>Tritonus</small>" : nm.sub ? "<small>" + nm.sub + "</small>" : "") + "</div>"
          : '<div class="name hidden">' + (state.countKey === i ? "Intervall bestimmen" : "? bestimmen") + "</div>";
        html.push('<div class="iv c-' + r.iv.cls + (state.countKey === i ? " sel" : "") + (ok ? " ok" : "") + '" data-row="' + i + '" role="button" tabindex="0" aria-pressed="' + (state.countKey === i) + '">' +
          '<div class="who"><span class="chip" style="background:var(--' + VKEYS[r.lo.voice] + ')">' + VKEYS[r.lo.voice] + '</span><span class="chip" style="background:var(--' + VKEYS[r.hi.voice] + ')">' + VKEYS[r.hi.voice] + "</span></div>" +
          '<div class="notes"><span class="nn">' + nn(r.lo.pitch) + "</span> → <span class=\"nn\">" + nn(r.hi.pitch) + "</span></div>" +
          name + "</div>");
        if (!state.evalOn && !ok && state.countKey === i && !askHere) html.push(ansBlock(s, r, i));
      });
      html.push("</div>");
      if (!state.evalOn) {
        html.push('<p class="hint" style="font-size:12.5px;margin-top:8px">' + (askHere
          ? "Der Abstand mit Rahmen wird oben gerade bestimmt. Tippen Sie auf eine andere Zeile, um mit ihr weiterzumachen."
          : "Tippen Sie auf eine Zeile: Die beiden Töne und die Tonstufen dazwischen werden auf der Klaviatur markiert. Zählen Sie selbst ab und wählen Sie dann den Namen des Intervalls.") + "</p>");
      }
      if (state.evalOn) {
        html.push('<div class="klang ' + a.kind + '">' + a.label + "</div>");
        html.push('<div class="legend"><span><i style="background:var(--perf)"></i>vollkommen (Prime, Oktave, Quinte)</span><span><i style="background:var(--imperf)"></i>unvollkommen (Terz, Sexte)</span><span><i style="background:var(--diss)"></i>Dissonanz (Sekunde, Septime, Tritonus, Quarte zum Bass)</span></div>');
      }
    }
    // Tastatur-Fokus merken (gleiche Schaltfläche nach dem Neuzeichnen wieder fokussieren)
    var ae = document.activeElement, fk = null, inAns = false;
    if (ae && el.contains(ae)) {
      fk = ["data-act", "data-a", "data-row", "data-view", "data-go", "data-st"].map(function (n) { return ae.getAttribute(n); });
      inAns = !!(ae.closest && ae.closest(".ans"));
    }
    el.innerHTML = html.join("");
    if (fk) {
      var same = function (b) { return ["data-act", "data-a", "data-row", "data-view", "data-go", "data-st"].every(function (n, j) { return b.getAttribute(n) === fk[j]; }); };
      var cand = fk.some(function (v) { return v != null; }) ? [].slice.call(el.querySelectorAll("button, [tabindex]")).filter(same)[0] : null;
      if (inAns && (!cand || cand.disabled)) {
        // Antwortknöpfe: sonst erster freier Knopf, während der Sperre das Antwortfeld, danach „Nächster Klang“
        cand = el.querySelector(".ans button:not([disabled])") || el.querySelector(".ans") ||
          el.querySelector('[data-act="nextopen"]') || el.querySelector(".st-card");
      }
      if (cand && !cand.disabled) cand.focus({ preventScroll: true });
    }
  }

  // Enter oder Leertaste auf einer Abstandszeile wie ein Tipp
  document.getElementById("panel").addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches(".iv[data-row]")) { e.preventDefault(); e.target.click(); }
  });
  document.getElementById("panel").addEventListener("click", function (e) {
    var col = e.target.closest(".lcol");
    if (col) { if (Sound.isPlaying()) stopPlayback(); select(+col.dataset.slice, { sound: state.tapSound }); return; }
    var b = e.target.closest("[data-act],[data-view],[data-row]");
    if (!b) return;
    cancelLater();
    var s = slices[state.sel];
    if (b.dataset.act === "close") {
      state.close = !state.close; state.countKey = null;
      if (state.close && state.view === "pairs") state.view = "bass"; // Paare zwischen Oberstimmen stimmen nur in echter Lage
      renderPanel();
    }
    else if (b.dataset.act === "stplay") {
      var k = +b.dataset.st;
      if (Sound.isPlaying() && state.stPlay === k) stopPlayback();
      else { if (Sound.isPlaying()) stopPlayback(); startPlayback({ from: stations[k].from, to: stations[k].to, st: k }); }
    }
    else if (b.dataset.act === "sttip") { var t = +b.dataset.st; state.tips[t] = !state.tips[t]; renderPanel(); }
    else if (b.dataset.act === "stcmp") { if (Sound.isPlaying()) stopPlayback(); openSheet("compare"); }
    else if (b.dataset.act === "ans") answer(+b.dataset.row, +b.dataset.a);
    else if (b.dataset.act === "nextopen") nextOpen();
    else if (b.dataset.act === "stgo") goStation(+b.dataset.go);
    else if (b.dataset.act === "chord") playChord(s.notes, 1.8);
    else if (b.dataset.act === "build") buildChord(s.notes);
    else if (b.dataset.act === "noterz") {
      var keep = s.notes.filter(function (n) {
        var r = s.analysis.toBass.filter(function (x) { return x.hi === n; })[0];
        return !r || r.iv.cls !== "imperf";
      });
      playChord(s.notes, 1.4);
      later(function () { playChord(keep, 1.6); toast("… und jetzt ohne Terz/Sexte"); }, 1650);
    } else if (b.dataset.view) {
      state.view = b.dataset.view; state.countKey = null;
      if (state.view === "pairs" && state.close) { state.close = false; toast("„Alle Paare“ zeigt die Töne in ihrer echten Lage."); }
      renderPanel();
    }
    else if (b.dataset.row != null) {
      var i = +b.dataset.row;
      state.countKey = state.countKey === i ? null : i;
      renderPanel();
      if (state.countKey != null) {
        var r = viewRows(s)[i];
        if (!r) return;
        rowTones(r);
        showAns();
      }
    }
  });

  /* ---------------- Klang abspielen ---------------- */
  var iosHinted = false;
  function ensureAudio() {
    var ok = Sound.init();
    if (!ok) { toast("Dieser Browser kann leider keinen Ton erzeugen."); return false; }
    var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (ios && !iosHinted) {
      iosHinted = true;
      var seen = false; try { seen = localStorage.getItem("am-ios-hint") === "1"; localStorage.setItem("am-ios-hint", "1"); } catch (e) {}
      if (!seen) toast("Wenn nichts zu hören ist: am iPhone den Lautlos-Schalter ausschalten und lauter drehen.");
    }
    setTimeout(function () {
      if (Sound.state() !== "running") toast("Der Ton ist gerade blockiert, etwa durch einen Anruf. Tippen Sie noch einmal auf den Abspielknopf oder laden Sie die Seite neu.");
    }, 900);
    return true;
  }
  /* zeitversetzte Klänge (Intervall vorspielen): werden bei jeder neuen Aktion verworfen */
  var timers = [];
  function later(fn, ms) { var id = setTimeout(function () { timers = timers.filter(function (x) { return x !== id; }); fn(); }, ms); timers.push(id); }
  function cancelLater() { timers.forEach(clearTimeout); timers = []; }
  function silence() { cancelLater(); if (Sound.isPlaying()) stopPlayback(); Sound.stopAll(); }
  /* Klang vorspielen. Stumm geschaltete Stimmen fehlen (dafür sind die Knöpfe S A T B da);
     force = Abstand vorspielen: die beiden Töne erklingen immer, auch wenn eine Stimme stumm ist. */
  function playChord(notes, dur, force) {
    if (!notes.length || !ensureAudio()) return;
    if (Sound.isPlaying()) stopPlayback();
    Sound.stopAll();
    var list = force ? notes : notes.filter(function (n) { return !state.muted[n.voice]; });
    if (!list.length) { toast("Diese Stimmen sind stumm geschaltet. Schalten Sie sie unten mit S A T B wieder ein."); return; }
    var t = Sound.now() + 0.03;
    list.forEach(function (n) { Sound.note(n.pitch.midi, t, dur, -1); });
  }
  function buildChord(notes) {
    if (!ensureAudio()) return;
    silence();
    var sorted = notes.filter(function (n) { return !state.muted[n.voice]; }).sort(function (a, b) { return a.pitch.midi - b.pitch.midi; });
    if (!sorted.length) { toast("Diese Stimmen sind stumm geschaltet. Schalten Sie sie unten mit S A T B wieder ein."); return; }
    var t = Sound.now() + 0.03, total = sorted.length * 0.75 + 1.4;
    sorted.forEach(function (n, i) { Sound.note(n.pitch.midi, t + i * 0.75, total - i * 0.75, -1); });
  }

  /* ---------------- Wiedergabe ---------------- */
  var scoreNotes = [];
  VOICES.forEach(function (v, vi) {
    var cur = null;
    v.events.forEach(function (e) {
      if (e.rest) { cur = null; return; }
      if (e.tiedFrom && cur) { cur.dur += e.dur; }
      else { cur = { voice: vi, midi: e.pitch.midi, start: e.start, dur: e.dur }; scoreNotes.push(cur); }
      if (!e.tieNext) cur = null;
    });
  });

  /* Mitlaufen beim Abspielen: gleichmäßig (Taktlücken mitgerechnet) und per GPU-Verschiebung statt
     ruckelnder scrollLeft-Sprünge in ganzen Pixeln */
  var playhead, follow = null;
  function followTarget(beat) {
    var vw = scrollEl.clientWidth, x = LEFT + MPAD + beat / 4 * MW;
    return Math.max(0, Math.min(W * scale - vw, x * scale - vw * 0.35));
  }
  function followTo(target) {
    follow.off = target - follow.base;
    document.getElementById("score-inner").style.transform = "translate3d(" + (-follow.off).toFixed(2) + "px,0,0)";
    updateLabels();
  }
  function followEnd() {
    if (!follow) return;
    var pos = follow.base + follow.off;
    follow = null;
    document.getElementById("score-inner").style.transform = "";
    scrollEl.scrollLeft = pos;
  }
  function startPlayback(range) {
    if (!ensureAudio()) return;
    cancelLater(); Sound.stopAll();
    var s = slices[state.sel];
    var from = s.start, to = SC.totalBeats, loop = state.loop;
    if (range) { from = range.from; to = range.to; loop = true; state.stPlay = range.st; }
    else {
      state.stPlay = null;
      if (state.loop) { from = Math.floor(s.start / 4 + 1e-9) * 4; to = from + 4; }
      if (from >= SC.totalBeats - 0.01 || (!state.loop && state.sel === lastSounding())) from = 0;
    }
    for (var v = 0; v < 4; v++) Sound.setMuted(v, state.muted[v]);
    document.body.classList.add("playing");
    playhead = document.getElementById("playhead");
    playhead.setAttribute("visibility", "visible");
    var lastIdx = -1;
    scrollEl.scrollLeft = Math.round(followTarget(from));
    follow = { base: scrollEl.scrollLeft, off: 0 };
    Sound.play({
      notes: scoreNotes, from: from, to: to, bpm: state.bpm, loop: loop,
      onFrame: function (beat) {
        var x = tx(beat);
        playhead.setAttribute("x1", fmt(x)); playhead.setAttribute("x2", fmt(x));
        if (follow) followTo(followTarget(beat));
        if (range) return; // Abschnitt einer Station: Frage und Antwortknöpfe bleiben beim gewählten Klang
        var idx = sliceAt(beat);
        if (idx !== lastIdx) { lastIdx = idx; state.sel = idx; state.countKey = null; updateSelection(false); renderPanel(); }
      },
      onEnd: function () { endUi(); }
    });
    if (range) renderPanel(); // Knopf zeigt „Stopp“
  }
  function endUi() {
    followEnd();
    document.body.classList.remove("playing");
    if (playhead) playhead.setAttribute("visibility", "hidden");
    if (state.stPlay != null) { state.stPlay = null; renderPanel(); } // Knopf „Stopp“ zurücksetzen
  }
  function stopPlayback() { Sound.stop(); endUi(); }

  /* ---------------- Bedienelemente ---------------- */
  function initControls() {
    scrollEl = document.getElementById("score-scroll");
    scrollEl.addEventListener("scroll", function () {
      if (follow) follow.base = scrollEl.scrollLeft; // Wischen während des Abspielens: Mitlaufen bleibt führend
      updateLabels();
    }, { passive: true });
    document.getElementById("btn-play").addEventListener("click", function () {
      if (Sound.isPlaying()) stopPlayback(); else startPlayback();
    });
    document.getElementById("btn-start").addEventListener("click", toStart);
    document.getElementById("score-labels").addEventListener("click", function (e) {
      if (e.target.closest(".lbl-clef")) toggleBassClef();
    });
    document.getElementById("btn-prev").addEventListener("click", function () { if (Sound.isPlaying()) stopPlayback(); step(-1); });
    document.getElementById("btn-next").addEventListener("click", function () { if (Sound.isPlaying()) stopPlayback(); step(1); });
    var loopBtn = document.getElementById("btn-loop");
    loopBtn.addEventListener("click", function () {
      state.loop = !state.loop; loopBtn.setAttribute("aria-pressed", state.loop);
      toast(state.loop ? "Wiederholen: der aktuelle Takt läuft in Schleife" : "Wiederholen aus");
      if (Sound.isPlaying()) { stopPlayback(); startPlayback(); }
    });
    var vt = document.getElementById("voice-toggles");
    vt.innerHTML = VOICES.map(function (v, i) {
      return '<button class="vt" data-v="' + i + '" style="--vc:var(--' + VKEYS[i] + ')" aria-pressed="true" aria-label="' + v.name + ' an/aus">' + v.id + "<small>" + v.name + "</small></button>";
    }).join("");
    vt.addEventListener("click", function (e) {
      var b = e.target.closest(".vt"); if (!b) return;
      var i = +b.dataset.v;
      state.muted[i] = !state.muted[i];
      b.classList.toggle("off", state.muted[i]); b.setAttribute("aria-pressed", !state.muted[i]);
      Sound.setMuted(i, state.muted[i]);
    });

    // Antippen in den Noten
    var down = null;
    scrollEl.addEventListener("pointerdown", function (e) { down = { x: e.clientX, y: e.clientY, sl: scrollEl.scrollLeft }; });
    scrollEl.addEventListener("click", function (e) {
      if (down && (Math.abs(e.clientX - down.x) > 10 || Math.abs(scrollEl.scrollLeft - down.sl) > 10)) return;
      if (e.target.closest && e.target.closest(".clef-tg")) { toggleBassClef(); return; }
      var r = svgEl.getBoundingClientRect();
      var x = (e.clientX - r.left) / scale;
      var best = 0, bd = 1e9;
      slices.forEach(function (s, i) {
        if (!s.notes.length) return;
        var d = Math.abs(tx(s.start) - x);
        if (d < bd) { bd = d; best = i; }
      });
      if (Sound.isPlaying()) stopPlayback();
      select(best, { sound: state.tapSound, scroll: true });
    });

    document.querySelectorAll("[data-sheet]").forEach(function (b) {
      b.addEventListener("click", function () { openSheet(b.dataset.sheet); });
    });
    document.getElementById("sheet-backdrop").addEventListener("click", closeSheet);
    document.querySelector(".sheet-close").addEventListener("click", closeSheet);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeSheet();
      var onControl = e.target.closest && e.target.closest("button, input, select, textarea, [role='button'], [role='switch'], [tabindex]");
      if (document.getElementById("sheet").hidden && !onControl) {
        if (e.key === "ArrowRight") step(1);
        if (e.key === "ArrowLeft") step(-1);
        if (e.key === "Home") toStart();
        if (e.key === " ") { e.preventDefault(); document.getElementById("btn-play").click(); }
      }
    });
    var rt;
    window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { fitScore(); updateSelection(!Sound.isPlaying()); }, 120); });
  }

  /* ---------------- Sheets ---------------- */
  var sheetCleanup = null;
  function openSheet(kind) {
    var body = document.getElementById("sheet-body");
    if (sheetCleanup) { sheetCleanup(); sheetCleanup = null; }
    if (kind === "settings" || kind === "compare") silence(); // Einstellungen ändern Notenbild/Tempo; Vergleich spielt selbst
    if (kind === "stations") body.innerHTML = stationsHtml();
    else if (kind === "compare") { body.innerHTML = compareHtml(); sheetCleanup = initCompare(body); }
    else if (kind === "stats") body.innerHTML = statsHtml();
    else if (kind === "settings") { body.innerHTML = settingsHtml(); initSettings(body); }
    var h2 = body.querySelector("h2"); if (h2) h2.id = "sheet-title";
    sheetOpener = document.activeElement;
    document.getElementById("sheet").hidden = false;
    document.getElementById("sheet-backdrop").hidden = false;
    document.getElementById("sheet").scrollTop = 0;
    var cl = document.querySelector(".sheet-close"); if (cl) cl.focus({ preventScroll: true });
  }
  var sheetOpener = null;
  function closeSheet() {
    if (sheetCleanup) { sheetCleanup(); sheetCleanup = null; }
    var wasOpen = !document.getElementById("sheet").hidden;
    document.getElementById("sheet").hidden = true;
    document.getElementById("sheet-backdrop").hidden = true;
    if (wasOpen && sheetOpener && document.body.contains(sheetOpener)) sheetOpener.focus({ preventScroll: true });
    sheetOpener = null;
  }

  function stationsHtml() {
    var h = ["<h2>Stationen</h2><p class=\"muted\">Die markierten Stellen in den Noten. Ein Tipp auf eine Station springt direkt dorthin.</p>"];
    stations.forEach(function (st, i) {
      var pg = stationProgress(i), badge = state.evalOn || !pg.total ? "" :
        pg.done >= pg.total ? '<em class="st-badge done">✓</em>' : pg.done ? '<em class="st-badge">' + pg.done + "/" + pg.total + "</em>" : "";
      h.push('<button class="st-item" data-st="' + i + '"><span class="st-num">' + (i + 1) + "</span><div><b>" + st.title + "</b><span>" + st.task + "</span></div>" + badge + "</button>");
    });
    setTimeout(function () {
      document.querySelectorAll("#sheet-body .st-item[data-st]").forEach(function (b) {
        b.addEventListener("click", function () {
          closeSheet();
          goStation(+b.dataset.st);
        });
      });
    });
    return h.join("");
  }

  function statsHtml() {
    var t = stats.total, k = stats.byKind;
    function pct(x, tt) { return Math.round(100 * (x || 0) / (tt || t)); }
    function tiles(kk, tt) {
      return '<div class="stat-big">' +
        '<div style="background:#fbecc4;color:#6a4800"><b>' + pct(kk.full, tt) + '%</b><span>mit Terz oder Sexte</span></div>' +
        '<div style="background:#e7eaee;color:#3e4653"><b>' + pct(kk.empty, tt) + '%</b><span>„leer“: nur Oktave/Quinte</span></div>' +
        '<div style="background:#fbd9d6;color:#8a1a14"><b>' + pct(kk.diss, tt) + '%</b><span>Dissonanz (Durchgang, Vorhalt)</span></div></div>';
    }
    var ivTotal = 0; Object.keys(stats.ivCount).forEach(function (x) { ivTotal += stats.ivCount[x]; });
    var groups = [
      ["Terz", ["Terz"], "var(--imperf)"],
      ["Sexte", ["Sexte"], "var(--imperf)"],
      ["Oktave/Prime", ["Oktave", "Prime"], "var(--perf)"],
      ["Quinte", ["Quinte"], "var(--perf)"],
      ["Quarte", ["Quarte"], "var(--diss)"],
      ["Sek./Sept./Trit.", ["Sekunde", "Septime", "Tritonus"], "var(--diss)"]
    ];
    var h = ["<h2>Auswertung: die ganze Seite</h2>",
      '<p class="muted">Alle Klänge mit mindestens zwei Stimmen (Takt 1 bis 46), gewichtet nach ihrer Dauer. Viele „leere“ Klänge stammen aus den zweistimmigen Imitationen am Anfang (Einsätze im Oktavabstand).</p>',
      tiles(k, t),
      "<h3>Nur Stellen, an denen alle vier Stimmen singen</h3>",
      tiles(stats.byKind4, stats.total4),
      "<h3>Welche Abstände zum tiefsten Ton kommen vor?</h3><div class=\"bars\">"];
    groups.forEach(function (g) {
      var v = 0; g[1].forEach(function (n) { v += stats.ivCount[n] || 0; });
      var p = Math.round(100 * v / ivTotal);
      h.push('<div class="bar-row"><span>' + g[0] + '</span><div class="track"><div class="fill" style="width:' + p + "%;background:" + g[2] + '"></div></div><span class="pct">' + p + "%</span></div>");
    });
    h.push("</div>");
    h.push('<div class="card"><b>Zur Einordnung</b><p>Terzen und Sexten sind jetzt <i>unvollkommene Konsonanzen</i> und prägen den Klang. Oktave und Quinte bleiben <i>vollkommen</i> und stehen vor allem an Abschnittsenden (etwa Takt 39: leerer Klang aus e, h und e). Auf dieser ganzen Seite gibt es <b>keine einzige Quint- oder Oktavparallele</b>. Die Quarte über dem Bass gilt als Dissonanz (Vorhalt, z. B. T. 24 und T. 29).</p></div>');
    h.push('<p class="muted">Das farbige Band unter den Noten zeigt jeden Klang: <b style="color:#b07800">gold</b> = mit Terz/Sexte, <b style="color:#5b6472">grau</b> = leer, <b style="color:#b4231d">rot</b> = Dissonanz.</p>');
    return h.join("");
  }

  /* --- Vergleich Mittelalter / Renaissance --- */
  var PASSAGES = [
    { id: "virgo", from: 24 * 4, to: 30 * 4 + 2, label: "„Virgo serena“ (Takt 25 bis 31)" } // nur bis T. 31, Zählzeit 1
  ];
  function organumNotes(p) {
    // Sopranmelodie + parallele Quinte darunter + Oktavverdopplungen = Quint-Organum
    var sop = scoreNotes.filter(function (n) { return n.voice === 0 && n.start + n.dur > p.from && n.start < p.to; });
    var res = [];
    sop.forEach(function (n) {
      [[0, 0, 0], [1, 7, 4], [2, 12, 7], [3, 19, 11]].forEach(function (d) {
        res.push({ voice: d[0], midi: n.midi - d[1], start: n.start, dur: n.dur, diaOff: d[2], src: n });
      });
    });
    return res;
  }
  function notesAtBeat(list, beat, organum) {
    var out = [];
    list.forEach(function (n) {
      if (n.start <= beat + 1e-6 && beat < n.start + n.dur - 1e-6) {
        var pitch;
        if (organum) {
          var srcEv = VOICES[0].events.filter(function (e) { return !e.rest && e.start <= n.src.start + 1e-6 && n.src.start < e.start + e.dur; })[0];
          pitch = pitchFromMidiDia(n.midi, srcEv.pitch.dia - n.diaOff);
        } else {
          var ev = VOICES[n.voice].events.filter(function (e) { return !e.rest && e.start <= n.start + 1e-6 && n.start < e.start + e.dur; })[0];
          pitch = ev.pitch;
        }
        out.push({ voice: n.voice, pitch: pitch });
      }
    });
    return out;
  }
  /* Notenband im Vergleich: alle Klänge des Abschnitts zusammengerückt in einem System */
  function bandCols(list, p, organum) {
    var times = {};
    list.forEach(function (n) {
      if (n.start + n.dur <= p.from + 1e-6 || n.start >= p.to - 1e-6) return;
      var s = Math.max(n.start, p.from); times[s.toFixed(3)] = s;
    });
    var cols = [];
    Object.keys(times).map(function (k) { return times[k]; }).sort(function (a, b) { return a - b; }).forEach(function (t) {
      var ns = notesAtBeat(list, t, organum);
      if (ns.length) cols.push({ start: t, notes: closeNotes(ns) });
    });
    // gemeinsame Oktavlage für den ganzen Abschnitt, möglichst mitten im Violinschlüssel
    var lo = 1e9, hi = -1e9;
    cols.forEach(function (c) { c.notes.forEach(function (n) { lo = Math.min(lo, n.pitch.dia - 30); hi = Math.max(hi, n.pitch.dia - 30); }); });
    var k = Math.round((4 - (lo + hi) / 2) / 7);
    while (hi + 7 * k > 12) k--;
    if (k) cols.forEach(function (c) {
      c.notes = c.notes.map(function (n) { return { voice: n.voice, pitch: pitchFromMidiDia(n.pitch.midi + 12 * k, n.pitch.dia + 7 * k) }; });
    });
    return cols;
  }
  var BAND_CL = 36, BAND_CW = 30;
  function bandSvg(cols) {
    var lpos = function (p) { return p.dia - 30; };
    var lo = 0, hi = 8;
    cols.forEach(function (c) { c.notes.forEach(function (n) { var q = lpos(n.pitch); lo = Math.min(lo, q); hi = Math.max(hi, q); }); });
    var T = 20 + Math.max(0, hi - 8) * SP / 2; // oben Platz für die Taktzahlen
    var ly = function (q) { return T + (8 - q) * SP / 2; };
    var vbW = BAND_CL + cols.length * BAND_CW + 6, vbH = ly(Math.min(lo, 0)) + 7;
    var o = ['<svg viewBox="0 0 ' + vbW + " " + fmt(vbH) + '" width="' + Math.round(vbW * 1.5) + '" height="' + Math.round(vbH * 1.5) + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Die Klänge des Abschnitts in einem System">'];
    o.push('<rect id="band-hl" x="0" y="2" width="' + (BAND_CW - 4) + '" height="' + fmt(vbH - 4) + '" rx="5" fill="rgba(255,196,0,.22)" stroke="rgba(214,150,0,.55)" stroke-width=".8" visibility="hidden"/>');
    for (var k = 0; k < 5; k++) o.push('<line x1="4" x2="' + (vbW - 4) + '" y1="' + fmt(T + k * SP) + '" y2="' + fmt(T + k * SP) + '" stroke="#8f877b" stroke-width=".8"/>');
    o.push('<g transform="translate(8,' + fmt(T) + ')"><path d="' + TREBLE_PATH + '" fill="none" stroke="#2b2620" stroke-width="1.7" stroke-linecap="round"/></g>');
    cols.forEach(function (c, i) {
      var x = BAND_CL + i * BAND_CW;
      if (Math.abs(c.start / 4 - Math.round(c.start / 4)) < 1e-6 && i > 0) {
        o.push('<line x1="' + (x - 1) + '" x2="' + (x - 1) + '" y1="' + fmt(T) + '" y2="' + fmt(T + 4 * SP) + '" stroke="#8f877b" stroke-width=".8"/>');
      }
      if (Math.abs(c.start / 4 - Math.round(c.start / 4)) < 1e-6) {
        o.push('<text x="' + (x + 1) + '" y="10" font-size="9.5" fill="#6f675c">' + (Math.round(c.start / 4) + 1) + "</text>");
      }
      o.push(chordHeads(c.notes, x + BAND_CW / 2, ly, lpos));
    });
    o.push("</svg>");
    return o.join("");
  }
  function compareHtml() {
    return ['<h2>Mittelalter und Renaissance im Vergleich</h2>',
      '<p class="muted">Dieselbe Melodie des Superius: einmal so, wie Josquin sie vertont hat, einmal im Stil des frühen Mittelalters' + (state.evalOn ? " (parallele Quinten und Oktaven)" : " (Organum)") + '. Beschreiben Sie Unterschiede im Klang.</p>',
      PASSAGES.length > 1
        ? '<div class="seg" id="cmp-pass" style="margin:6px 0">' + PASSAGES.map(function (p, i) { return '<button data-p="' + i + '" class="' + (i === 0 ? "on" : "") + '">' + p.label + "</button>"; }).join("") + "</div>"
        : '<div id="cmp-pass" class="cmp-one">' + PASSAGES[0].label + "</div>",
      '<div class="btn-row"><button class="big-btn" data-cmp="orig">Josquin<small>Renaissance, um 1480</small></button><button class="big-btn" data-cmp="org">Mittelalter-Stil<small>' + (state.evalOn ? "Quinten &amp; Oktaven parallel" : "Organum, um 900") + '</small></button></div>',
      '<div class="card"><div class="cmp-band" id="cmp-band"></div><div class="mini-kbd" id="cmp-kbd">' + keyboardSvg([]) + '</div><div class="cmp-live" id="cmp-live">Tippen Sie oben auf eine Version.</div></div>',
      state.evalOn ? ["<h3>Warum galt die Terz im Mittelalter als unrein?</h3>",
      '<p class="muted">Im Mittelalter stimmte man nach Pythagoras: reine Quinten, aber dadurch zu große, raue Terzen. In der Renaissance setzten sich reine (kleinere) Terzen durch. Hören Sie sich die große Terz c′ bis e′ an:</p>',
      '<div class="btn-row"><button class="big-btn" data-t="pyth">pythagoreisch<small>Mittelalter · 81:64</small></button><button class="big-btn" data-t="just">rein<small>Renaissance · 5:4</small></button><button class="big-btn" data-t="equal">heute<small>Klavierstimmung</small></button></div>',
      '<p class="muted" style="margin-top:8px">Achten Sie auf das „Flirren“ (Schwebung): Je ruhiger der Klang, desto reiner.</p>'].join("") : ""
    ].join("");
  }
  function initCompare(body) {
    var pass = 0, liveEl = body.querySelector("#cmp-live"), kbdEl = body.querySelector("#cmp-kbd");
    var bandEl = body.querySelector("#cmp-band"), band = { cols: [], idx: -1 };
    function drawBand(org) {
      var p = PASSAGES[pass];
      band.cols = bandCols(org ? organumNotes(p) : scoreNotes, p, org); band.idx = -1;
      bandEl.innerHTML = bandSvg(band.cols);
      bandEl.scrollLeft = 0;
    }
    function bandTo(beat) {
      var i = -1;
      band.cols.forEach(function (c, j) { if (c.start <= beat + 1e-6) i = j; });
      if (i === band.idx || i < 0) return;
      band.idx = i;
      var hl = bandEl.querySelector("#band-hl");
      if (hl) { hl.setAttribute("x", BAND_CL + i * BAND_CW + 2); hl.setAttribute("visibility", "visible"); }
      var x = (BAND_CL + i * BAND_CW) * 1.5;
      bandEl.scrollTo({ left: Math.max(0, x - bandEl.clientWidth * 0.35), behavior: "smooth" });
    }
    drawBand(false);
    body.querySelector("#cmp-pass").addEventListener("click", function (e) {
      var b = e.target.closest("[data-p]"); if (!b) return;
      pass = +b.dataset.p;
      body.querySelectorAll("#cmp-pass button").forEach(function (x) { x.classList.toggle("on", x === b); });
      drawBand(false);
    });
    function liveFor(notes) {
      kbdEl.innerHTML = keyboardSvg(notes);
      if (notes.length < 2 || !state.evalOn) { liveEl.textContent = notes.length ? "Achten Sie auf die Abstände zwischen den Tönen." : ""; return; }
      var a = Theory.analyse(notes);
      var names = a.toBass.map(function (x) { return x.iv.name; });
      var uniq = names.filter(function (n, i) { return names.indexOf(n) === i; });
      liveEl.innerHTML = "Abstände zum tiefsten Ton: " + uniq.join(", ");
    }
    body.querySelectorAll("[data-cmp]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (!ensureAudio()) return;
        var p = PASSAGES[pass], org = b.dataset.cmp === "org";
        var list = org ? organumNotes(p) : scoreNotes;
        var last = -1;
        drawBand(org);
        Sound.play({
          notes: list, from: p.from, to: p.to, bpm: state.bpm, loop: false,
          onFrame: function (beat) {
            var q = Math.floor(beat * 2) / 2;
            if (q !== last) { last = q; liveFor(notesAtBeat(list, beat, org)); }
            bandTo(beat);
          },
          onEnd: function () {
            body.querySelectorAll("[data-cmp]").forEach(function (x) { x.classList.remove("on"); });
            for (var v = 0; v < 4; v++) Sound.setMuted(v, state.muted[v]);
          }
        });
        body.querySelectorAll("[data-cmp]").forEach(function (x) { x.classList.toggle("on", x === b); });
        for (var v = 0; v < 4; v++) Sound.setMuted(v, false);
      });
    });
    body.querySelectorAll("[data-t]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (!ensureAudio()) return;
        Sound.stop();
        var c = 261.63, ratio = { pyth: 81 / 64, just: 5 / 4, equal: Math.pow(2, 4 / 12) }[b.dataset.t];
        var t = Sound.now() + 0.03;
        Sound.tone(c, t, 3, -1, 0.2); Sound.tone(c * ratio, t, 3, -1, 0.2);
        body.querySelectorAll("[data-t]").forEach(function (x) { x.classList.toggle("on", x === b); });
        var c4 = Theory.parsePitch("C4"), e4 = Theory.parsePitch("E4");
        kbdEl.innerHTML = keyboardSvg([{ voice: 3, pitch: c4 }, { voice: 0, pitch: e4 }]);
        liveEl.textContent = "Große Terz c′ bis e′ (" + b.querySelector("small").textContent + ")";
      });
    });
    return function () { Sound.stop(); Sound.stopAll(); for (var v = 0; v < 4; v++) Sound.setMuted(v, state.muted[v]); };
  }

  function settingsHtml() {
    function sw(id, on, label) { return '<button class="switch" role="switch" id="' + id + '" aria-checked="' + on + '" aria-label="' + (label || "") + '"></button>'; }
    return ["<h2>Einstellungen &amp; Hilfe</h2>",
      '<div class="card">',
      '<div class="row"><div>Tempo<small id="bpm-l">♩ = ' + state.bpm + "</small></div></div>",
      '<input type="range" id="bpm" aria-label="Tempo" min="50" max="180" step="2" value="' + state.bpm + '">',
      '<div class="row"><div>Stimmen farbig<small>Jede Stimme in eigener Farbe</small></div>' + sw("sw-colors", state.colors, "Stimmen farbig") + "</div>",
      TEACHER ? '<div class="row"><div>Weite Intervalle als Dezime usw.<small>Aus = „Terz + 1 Oktave“</small></div>' + sw("sw-compound", state.compound, "Weite Intervalle als Dezime") + "</div>" : "",
      '<div class="row"><div>Bassus im Violinschlüssel<small>Violinschlüssel mit 8 statt Bassschlüssel</small></div>' + sw("sw-basstreble", state.bassTreble, "Bassus im Violinschlüssel") + "</div>",
      '<div class="row"><div>Klang beim Antippen abspielen</div>' + sw("sw-tap", state.tapSound, "Klang beim Antippen abspielen") + "</div>",
      '<div class="row"><div>Meine Ergebnisse<small>Bestimmte Abstände auf diesem Gerät löschen</small></div><button class="pill" id="reset-ans">Zurücksetzen</button></div>',
      TEACHER ? '<div class="row"><div><b>Auswertung zeigen</b><small>Intervallnamen, Farben nach Konsonanz, Klangband, Dreiklang. Aus = Schüleransicht</small></div>' + sw("sw-eval", state.evalOn) + "</div>" : "",
      "</div>",
      "<h3>So funktioniert’s</h3>",
      "<p>Der Abspielknopf spielt ab der markierten Stelle. Mit den Pfeilen ‹ › gehen Sie Klang für Klang weiter. Tippen Sie in den Noten auf eine Stelle, um den Klang zu untersuchen. Mit S A T B (Superius, Altus, Tenor, Bassus) schalten Sie Stimmen stumm. Ein Tipp auf den Bassschlüssel schreibt den Bassus im Violinschlüssel.</p>",
      "<p>„Stimmen zusammenrücken“ schreibt alle vier Stimmen in ein System und rückt sie so zusammen, dass alle höchstens eine Oktave über dem tiefsten Ton liegen. So können Sie die Abstände leichter abzählen. Bei den Stationen ist das automatisch eingeschaltet.</p>",
      "<p>Die <b>markierten Stellen</b> in den Noten sind die Stationen. Dort finden Sie die Aufgabe, können den Abschnitt in Schleife anhören und sich bei Bedarf einen Tipp holen.</p>",
      "<p>Unten sehen Sie die klingenden Töne auf der Klaviatur. Bestimmen Sie die Abstände der Stimmen: Tippen Sie auf eine Zeile, dann werden die beiden Töne und die Tonstufen dazwischen auf der Klaviatur markiert. Zählen Sie selbst ab und wählen Sie dann den Namen des Intervalls. Die App zeigt Ihnen, ob er stimmt. Erst eine richtige Antwort wird angezeigt.</p>",
      '<h3>Wenn kein Ton kommt</h3><p class="muted">iPhone: Lautlos-Schalter ausschalten und Lautstärke hochdrehen. Am besten mit Kopfhörern arbeiten, denn der Bass ist auf Handylautsprechern leise.</p>',
      '<p class="muted" style="margin-top:16px">Notentext: Josquin Desprez, <i>Ave Maria … virgo serena</i>, Takt 1 bis 46. Funktioniert nach dem ersten Laden auch offline.</p>'
    ].join("");
  }
  function initSettings(body) {
    var bpm = body.querySelector("#bpm");
    bpm.addEventListener("input", function () { state.bpm = +bpm.value; body.querySelector("#bpm-l").textContent = "♩ = " + state.bpm; persist(); });
    function bind(id, key, after) {
      var el = body.querySelector("#" + id); if (!el) return;
      el.addEventListener("click", function () {
        state[key] = !state[key]; el.setAttribute("aria-checked", state[key]); persist(); if (after) after();
      });
    }
    bind("sw-colors", "colors", applyColors);
    bind("sw-compound", "compound", renderPanel);
    bind("sw-tap", "tapSound");
    bind("sw-basstreble", "bassTreble", redrawScoreKeepView);
    bind("sw-eval", "evalOn", function () { fitScore(); renderPanel(); });
    var ra = body.querySelector("#reset-ans");
    if (ra) ra.addEventListener("click", function () {
      if (!confirm("Alle bestimmten Abstände auf diesem Gerät löschen?")) return;
      solved = {}; saveSolved(); state.att = {}; state.fb = null; renderPanel(); toast("Ergebnisse gelöscht");
    });
  }
  function applyColors() { document.body.classList.toggle("nocolor", !state.colors); }

  /* ---------------- kein Zoomen (wie eine echte App) ---------------- */
  ["gesturestart", "gesturechange", "gestureend"].forEach(function (ev) {
    document.addEventListener(ev, function (e) { e.preventDefault(); }, { passive: false });
  });
  document.addEventListener("touchmove", function (e) { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
  // Doppeltipp-Zoom verhindert touch-action: manipulation (CSS), so bleiben schnelle Doppeltipps auf ◀ ▶ möglich
  document.addEventListener("dblclick", function (e) { e.preventDefault(); }, { passive: false });
  // Mac: Strg/⌘ + Mausrad bzw. Trackpad-Zoom und ⌘ +/−/0 zoomen nicht
  window.addEventListener("wheel", function (e) { if (e.ctrlKey || e.metaKey) e.preventDefault(); }, { passive: false });
  window.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && ["+", "-", "=", "0"].indexOf(e.key) >= 0) e.preventDefault();
  });
  // ist die Seite trotzdem vergrößert (z. B. Bedienungshilfen), zurücksetzen
  if (window.visualViewport) window.visualViewport.addEventListener("resize", function () {
    if ((window.visualViewport.scale || 1) <= 1.01) return;
    var meta = document.querySelector('meta[name="viewport"]'), c = meta.content;
    meta.content = "width=device-width, initial-scale=1, maximum-scale=1";
    requestAnimationFrame(function () { meta.content = c; });
  });
  // langes Halten / Rechtsklick öffnet kein Browsermenü
  window.addEventListener("contextmenu", function (e) {
    if (!(e.target.closest && e.target.closest("input, textarea, [contenteditable='true'], .markierbar"))) e.preventDefault();
  });
  // nach Klick mit Maus oder Finger keinen Fokusrahmen stehen lassen (Tastatur-Fokus bleibt)
  window.addEventListener("click", function (e) {
    if (e.detail === 0) return;
    var el = e.target.closest && e.target.closest("button, a[href], [role='button'], [role='tab']");
    if (el) setTimeout(function () { if (document.activeElement === el) el.blur(); });
  });

  /* ---------------- Sichtbare Höhe (ältere iPhones kennen kein dvh) ---------------- */
  function setAppHeight() { document.documentElement.style.setProperty("--app-h", window.innerHeight + "px"); }
  setAppHeight();
  window.addEventListener("resize", setAppHeight);
  window.addEventListener("orientationchange", function () { setTimeout(function () { setAppHeight(); fitScore(); }, 250); });

  /* ---------------- Handy gesperrt / App gewechselt ---------------- */
  function goneAway() { if (Sound.isPlaying()) stopPlayback(); Sound.suspendAll(); }
  document.addEventListener("visibilitychange", function () { if (document.hidden) goneAway(); });
  window.addEventListener("pagehide", goneAway);

  /* Kurze Ansage für Screenreader (VoiceOver), ohne dass das ganze Feld vorgelesen wird */
  function announce(msg) {
    var el = document.getElementById("sr-live"); if (!el) return;
    el.textContent = ""; setTimeout(function () { el.textContent = msg; }, 60);
  }

  /* ---------------- Toast ---------------- */
  var toastT;
  function toast(msg) {
    var t = document.getElementById("toast");
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 3200);
  }

  /* ---------------- Start ---------------- */
  document.body.classList.toggle("teacher", TEACHER);
  applyColors();
  initControls();
  renderScore();
  // nach Neuladen an derselben Stelle weitermachen
  var pos = null;
  try { pos = JSON.parse(sessionStorage.getItem("am-pos") || "null"); } catch (e) {}
  if (pos && pos.sel > 0 && pos.sel < slices.length) {
    state.close = !!pos.close;
    select(pos.sel, { scroll: false });
    var ps = slices[state.sel];
    ensureVisible(tx(ps.start) - 8, tx(ps.end) - 8, true);
  } else select(0, { scroll: false });
  if (TEACHER) toast("Lehrkraft-Modus: Auswertung ist sichtbar");
})();
