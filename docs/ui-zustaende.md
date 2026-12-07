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

**Ausnahme Regalzellen:** Dort trägt die Fläche schon Daten (belegt, Umschlag, MHD). Darum ist „gewählt“ dort ein 3 px Rahmen in Textfarbe, keine Fläche. Hover ist ein 1 px Rahmen.

Farben sind nur Graustufen; Farbe bleibt den Daten vorbehalten (Ebenenfarben, Umschlag, Haltbarkeit, Warnung).
