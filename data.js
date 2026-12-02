/*
 * Josquin Desprez: Ave Maria … virgo serena, T. 1–46
 * (nach der Schulbuch-Ausgabe, Taktzählung wie im Buch)
 *
 * Format pro Takt:  TON:DAUER[~][:Silbe]
 *   TON    = klingende Tonhöhe (C4 = eingestrichenes c), "r" = Pause
 *   DAUER  = in Vierteln (4 = Ganze, 2 = Halbe, 1 = Viertel, .5 = Achtel, 1.5/3 = punktiert)
 *   ~      = Haltebogen zur nächsten Note
 *   Takte werden mit | getrennt. Alt und Tenor stehen im Buch im Violinschlüssel mit 8
 *   (klingen eine Oktave tiefer) – hier ist schon die klingende Höhe eingetragen.
 */
window.SCORE = {
  title: "Ave Maria … virgo serena",
  composer: "Josquin Desprez",
  measures: 46,
  beatsPerMeasure: 4,
  voices: [
    {
      id: "S", name: "Superius", clef: "treble", color: "#d0443c",
      music: `
      G4:2:A- C5:2~:ve | C5:2 C5:2:Ma- | D5:2:ri- E5:2 | C5:4:a | r:4 | r:4 | r:4 |
      C5:3:gra- B4:1 | A4:2:ti- G4:2:a | A4:1:ple- G4:1 C5:2~ |
      C5:1 B4:.5 A4:.5 B4:2 | C5:4:na. | r:4 | r:4 | r:4 | r:2 C5:2~:Do- |
      C5:1 C5:1:mi- C5:2:nus | D5:2:te- E5:2 | C5:1.5 B4:.5 A4:1 G4:1 |
      F4:2 E4:1 C5:1~ | C5:.5 B4:.5 A4:2 G4:1 | F4:2 E4:2:cum, | r:4 | r:4 |
      C5:4:Vir- | A4:2:go G4:2:se- | C5:2:re- D5:2 |
      E5:2:na, r:1 E5:1~:se- | E5:.5 D5:.5 C5:2:re- B4:1 | C5:4:na. |
      r:2 C5:2:A- | C5:2:ve D5:2:cu- | E5:2:jus E5:1:con- F5:1~:cep- |
      F5:.5 E5:.5 E5:2 D5:1:ti- | E5:4:o | r:4 | r:4 | r:4 | r:4 |
      r:2 E5:2:so- | E5:2:le- E5:2:mni | F5:3:ple- E5:1:na | D5:2:gau- C5:2:di- |
      B4:2:o, G4:2:coe- |
      A4:2:le- B4:2:sti- | C5:2:a, A4:2:ter-`
    },
    {
      id: "A", name: "Altus", clef: "treble8", color: "#d9821a",
      music: `
      r:4 | r:4 | G3:2:A- C4:2~:ve | C4:2 C4:2:Ma- | D4:2:ri- E4:2 | C4:4:a | r:4 |
      r:4 | r:4 | C4:3:gra- B3:1 |
      A3:2:ti- G3:2:a | A3:1:ple- G3:1 C4:2~ | C4:1 B3:.5 A3:.5 B3:2 | C4:4:na. | r:4 | r:4 |
      r:4 | r:2 C4:2~:Do- | C4:1 C4:1:mi- C4:2:nus |
      D4:2:te- E4:2 | C4:4:cum, | r:4 | C4:4:Vir- | A3:2:go G3:2:se- |
      A3:1.5:re- B3:.5 C4:2~ | C4:1 D4:1 E4:2~ | E4:1 D4:.5 C4:.5 G4:1.5 F4:.5 |
      E4:.5 D4:.5 C4:3 | E4:1 F4:1 G4:2 | E4:4:na, |
      r:2 C4:2:A- | E4:2:ve F4:2:cu- | G4:2:jus G4:1:con- A4:1~:cep- |
      A4:1 G4:1 F4:2:ti- | E4:4:o | r:2 A3:2:con- | B3:3:cep- C4:1~:ti- |
      C4:.5 B3:.5 B3:2 A3:1:ti- | B3:4:o |
      r:2 C4:2:so- | C4:2:le- C4:2:mni | C4:3:ple- D4:.5 E4:.5 | F4:1 D4:1 G4:2~:na |
      G4:4 | F4:1:gau- A4:1:di- G4:2:o, | C4:2:coe- A4:2`
    },
    {
      id: "T", name: "Tenor", clef: "treble8", color: "#2a9356",
      music: `
      r:4 | r:4 | r:4 | r:4 | G3:2:A- C4:2~:ve | C4:2 C4:2:Ma- | D4:2:ri- E4:2 |
      C4:4:a | r:4 | r:4 |
      r:4 | C4:3:gra- B3:1 | A3:2:ti- G3:2:a | A3:1:ple- G3:1 C4:2~ | C4:1 B3:.5 A3:.5 B3:2 |
      C4:4:na. | r:4 | r:4 | r:4 |
      r:2 C4:2~:Do- | C4:1 C4:1:mi- C4:2:nus | D4:2:te- E4:2 | C4:1 E4:1.5 D4:.5 G4:1~ |
      G4:1 F#4:1 G4:2:cum | r:4 | C4:4:Vir- | A3:2:go G3:2:se- |
      G4:1.5:re- F4:.5 E4:.5 D4:.5 C4:1~ | C4:.5 B3:.5 C4:1 D4:2 | C4:4~:na. |
      C4:4 | r:4 | r:4 | r:4 | r:2 C4:2:A- |
      C4:2:ve D4:2:cu- | E4:2:jus E4:1:con- F4:1~:cep- | F4:.5 E4:.5 E4:2 D4:1:ti- | E4:4:o |
      r:2 G4:2:so- | G4:2:le- G4:2:mni | A4:3:ple- G4:1:na | F4:2:gau- E4:2:di- |
      D4:2:o, B3:1:coe- C4:1~:le |
      C4:1 D4:2:sti- E4:1~:a, | E4:1 C4:2:ter- D4:1:re-`
    },
    {
      id: "B", name: "Bassus", clef: "bass", color: "#2f67c9",
      music: `
      r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | G2:2:A- C3:2~:ve | C3:2 C3:2:Ma- |
      D3:2:ri- E3:2 | C3:4:a |
      r:4 | r:4 | r:4 | C3:3:gra- B2:1 | A2:2:ti- G2:2:a | A2:3:ple- B2:1 | C3:4:na. |
      r:4 | r:4 |
      r:4 | r:4 | r:2 C3:2~:Do- | C3:1 C3:1:mi- C3:2:nus | D3:2:te- E3:2 | C3:4:cum |
      r:4 | r:4 |
      C3:4:Vir- | A2:2:go G2:2:se- | A2:3:re- B2:1 | C3:4:na. | r:4 | r:4 | r:4 |
      r:2 C3:2:A- |
      E3:2:ve F3:2:cu- | G3:2:jus G3:1:con- A3:1~:cep- | A3:1 G3:1 F3:2:ti- | E3:4:o |
      r:2 C3:2:so- | C3:2:le- C3:2:mni | F3:1.5:ple- E3:.5 F3:1 C3:1:na |
      D3:1:gau- Bb2:1:di- C3:2 | G3:3:o E3:1:coe- |
      F3:2:le- G3:2:sti- | A3:3:a, F3:1:ter-`
    }
  ],

  /* Übersetzungen wie im Buch (Takt, Text) */
  translations: [
    [1, "Sei gegrüßt, Maria"],
    [8, "voll der Gnade"],
    [16, "Der Herr ist mit dir"],
    [25, "heitere Jungfrau"],
    [31, "Sei gegrüßt, deren Empfängnis"],
    [40, "voll feierlicher Freude"],
    [44, "Himmel und Erde …"]
  ],

  /* Stationen = die markierten Stellen (Arbeitsauftrag 3).
     Zählzeiten in Halben (alla breve): 1 = Taktanfang, 2 = Taktmitte
     takte: markierter Bereich · start: [Takt, Zählzeit], wo die App hinspringt
     ab: erst ab hier zählen die Klänge für die Selbstkontrolle (sonst ab Bereichsanfang)
     Lehrkraft kann eigene Stationen per Link setzen: ?stationen=8.1,29.1,40.2  */
  stations: [
    {
      takte: [32, 33], start: [32, 1], titel: "Takt 32 bis 33",
      aufgabe: "Hier singen nur zwei Stimmen. Bestimmen Sie bei jedem Klang den Abstand zwischen ihnen und beschreiben Sie Auffälligkeiten.",
      tipp: "Zählen Sie auf der Klaviatur die markierten Tasten vom Altus (unten) bis zum Superius (oben) ab. Der untere Ton ist 1."
    },
    {
      takte: [36, 37], start: [36, 2], ab: [36, 2], titel: "Takt 36 bis 37",
      aufgabe: "Ab Zählzeit 2 in Takt 36 singen drei Stimmen. Bestimmen Sie bei jedem Klang den Abstand vom Bassus zum Altus und benennen Sie den Abstand, der immer wiederkehrt. Vergleichen Sie anschließend Bassus und Tenor mit Station 1.",
      tipp: "Schalten Sie unten den Tenor aus (Knopf T). Dann hören Sie beim Anhören nur Bassus und Altus. Die App fragt zuerst den Abstand vom Bassus zum Altus ab, danach den vom Bassus zum Tenor."
    },
    {
      takte: [39, 40], start: [40, 2], titel: "Takt 39 bis 40",
      aufgabe: "Hören Sie sich Takt 39 und 40 an. Bestimmen Sie die Töne und Abstände im Klang von Takt 40 (ab Zählzeit 2). Vergleichen Sie ihn mit dem Schlussklang von Takt 39 und beschreiben Sie Unterschiede.",
      tipp: "Zählen Sie in beiden Klängen alle Abstände vom tiefsten Ton aus. Achten Sie auf den Abstand, der in Takt 40 dazukommt und in Takt 39 fehlt.",
      vergleich: true
    }
  ]
};
