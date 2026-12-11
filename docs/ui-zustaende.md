# Zustände im Interface

Eine Regel für alles Anklickbare: Navigation, Gänge, Tabellenzeilen, Umschalter, Knöpfe, Kandidaten am Handheld.

| Zustand | Aussehen | Token |
|---|---|---|
| Ruhe | keine Fläche, Text normal | – |
| Hover | leichte Fläche | `--hover` |
| Gewählt (aktuelle Seite, gewählte Zeile, gewählter Gang, aktive Ansicht) | etwas dunklere Fläche + halbfett. Keine Balken, keine Schatten, kein anderer Rahmen | `--sel` |
| Gedrückt | noch etwas dunkler, solange gedrückt | `--press` |
| Tastaturfokus | 2 px Rahmen in Blau, 2 px Abstand | `--focus` |
| Gesperrt / nicht Teil des Prototyps | Text blass, kein Hover | `--faint` |

Haupt-Knopf (schwarz): Hover etwas heller (`--ink-hover`). Gesperrt: graue Fläche, blasser Text.

**Ausnahme Regalzellen:** Dort trägt die Fläche schon Daten (belegt, Umschlag, MHD). Darum ist „gewählt“ dort ein 3 px Rahmen in dunklem Blau (`--wahl`, aus der Familie der Belegt-Fläche), keine Fläche. Schwarz bleibt „reserviert“ vorbehalten, so sind die beiden zu unterscheiden. Hover ist ein 1 px Rahmen.

**Auswahl aufheben:** Ein Klick neben die Fächer (Rand, Feld-Kopf, im 3D-Bild ins Leere) hebt die Auswahl auf, in beiden Ansichten. Ziehen im 3D-Bild zählt nicht als Klick. Beim Platzwählen fällt nur das angeklickte Ziel weg, die Aufgabe bleibt offen.

**Regal in 3D:** dieselben Zustände, als Linien um das Fach. Die Linien liegen im Raum: Was davor steht, verdeckt sie, und es sind nur die Kanten gezeichnet, die man von der Kamera aus sieht (kein Drahtgitter, durch das die Rückseite scheint). Gewählt: kein Rahmen, sondern die ganze Öffnung zum Gang als halb durchsichtige Fläche in dunklem Blau (`--wahl`, Deckkraft 65 %). Hover: dieselbe Fläche, blasser (Deckkraft 30 %). Zum gewählten Fach stehen „Feld“ und „Ebene“ am Rand halbfett. Prüfen: 3 px Linie in Warnfarbe um die Palette. Reserviert: durchscheinender Quader mit 2 px Linie. Die Fläche des Quaders trägt dieselbe Farbe wie die Zelle in der Vorderansicht.

**Platz von Hand wählen (Regal, beide Ansichten):** Mögliche Fächer bleiben klar und bekommen eine dünne Linie; alle anderen Fächer und Paletten treten zurück (blasser). Das gewählte Ziel trägt die 3 px Linie von „gewählt“. Keine neue Farbe.

Farben sind nur Graustufen; Farbe bleibt den Daten vorbehalten (Ebenenfarben, Umschlag, Haltbarkeit, Warnung). Einzige Ausnahme: das gewählte Fach im Regal (`--wahl`).

## Zeichen der Plätze

Drei Fassungen, umgeschaltet über die Adresse (`?zeichen=zahl`, `?zeichen=rom`, ohne Zusatz die alte). Festgelegt in `mark.js`, alle Ansichten lesen von dort.

| Fassung | Ebene | Fach |
|---|---|---|
| alt | Farbe, Zahl im Zeichen | Form: Dreieck 1, Kreis 2, Quadrat 3 |
| zahl | Farbe und Form: 4 Kreis, 3 Dreieck, 2 Quadrat, 1 Raute | Zahl im Zeichen: 1, 2, 3 |
| rom | wie zahl | römische Zahl im Zeichen: I, II, III (Schrift mit Füßchen, sonst sehen sie aus wie Striche) |

In den neuen Fassungen steht die Form der Ebene überall dort, wo vorher der Farbstreifen oder das Farbquadrat der Ebene stand (Regalkarte am Handheld, Vorderansicht, 3D, Fachdetail). Unter der Regalkarte am Handheld stehen statt der Formen die Zahlen der Fächer.

## Maße und Abstände

- Abstände nur aus der Reihe 4 · 8 · 12 · 16 · 20 · 24 px (`--s1` … `--s6`).
- Bedienelemente am Rechner (Auswahl, Suche, Umschalter, Knöpfe in Details): eine Höhe, 32 px (`--ctl-h`), seitlicher Innenabstand 12 px; Knöpfe 16 px.
- Auswahlfelder: eigener Pfeil, 12 px vom rechten Rand, Text mit 34 px Platz bis zum Pfeil.
- Navigation: Zeilen 36 px (Bereich) und 32 px (Seite); der Text der Seiten steht genau unter dem Text der Bereiche.
- Spalten: 20 px Rand links und rechts in Köpfen, Zonen und Tabellen; erste und letzte Tabellenspalte bündig mit dem Kopf.
- Tabellenzeilen 40 px, Kopfzeile 36 px, Zellen 12 px seitlich.
- Ecken: 8 px für Bedienelemente, 6 px für Listeneinträge.
- Handheld: Hauptknöpfe mindestens 48 px hoch (Daumen).
