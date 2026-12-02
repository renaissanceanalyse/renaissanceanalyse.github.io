# Gestaltung: „Notenheft“

Entschieden am 02.12.2026 (Richtung A). Diese Werte gelten für alle Änderungen. Neue Bauteile nehmen diese Werte, keine Einzelwerte erfinden.

## Grundidee
Ruhig wie Papier und Tinte. Heller Papierton, Weinrot als einzige Akzentfarbe, Noten in den Stimmfarben.

## Feste Werte (CSS-Variablen in style.css)
- Radius: `--r: 8px` für alle Knöpfe, Karten, Fenster. `--r-s: 5px` für kleine Kästchen (Stimm-Chips S A T B, Stationsnummern, Marker auf der Klaviatur). Keine Pillen, keine Kreise.
- Knopfhöhe: `--btn: 44px`.
- Schriftgrößen: 14 (Nebentext) · 16 (Fließtext) · 18 · 22 (Fenstertitel).
- Schrift: Überschriften in Buchschrift `--serif` (Iowan Old Style, Charter, Palatino, Georgia). Text in der Systemschrift. Noten-Text (Silben, Tonnamen) in Georgia.
- Ziffern mit fester Breite (`tabular-nums`).

## Farben und ihre Bedeutung
- Weinrot `#6e1d3a`: Kopfzeile, Titel, Abspielen, eingeschaltete Schalter, gedrückte Wiederholtaste.
- Gelb: nur „ausgewählt“ (gewählter Klang, gewählte Zeile, markierte Tasten auf der Klaviatur).
- Stimmfarben nur für Stimmen: Superius `#c8326f`, Altus `#b85c14` (gebranntes Orange, kein Lila), Tenor `#1d7a4c`, Bassus `#2563c4`. Weiße Schrift darauf hat mindestens 4,5:1 Kontrast.
- „Richtig“ in Tinte `#23201b` mit ✓, nicht grün (Grün gehört dem Tenor).

## Symbole
- Linien-Icons wie in der Transportleiste, keine Emojis, keine Textzeichen wie ▶ ■ als Icon.
- Im Text heißen die Pfeilknöpfe „Pfeile ‹ ›“, der Abspielknopf „Abspielknopf“.

## Offen
- Eigene Schriftdatei (lokal eingebunden) statt Systemschrift: braucht einen einmaligen Download, erst nach Zustimmung.
