# einlagerung-prototyp

Funktionsmodell für die Einlagerung im Lager: Handheld (Handy) und später WMS (Rechner).
Platzetiketten mit einem Zeichen in drei Fassungen, gewählt über die Adresse der Seite (gilt für `index.html` und `wms.html`):

| Adresse | Zeichen |
|---|---|
| ohne Zusatz | Farbe = Ebene, Form = Fach (Dreieck 1, Kreis 2, Quadrat 3), Ebene als Zahl im Zeichen |
| `?zeichen=zahl` | Farbe und Form = Ebene (4 Kreis, 3 Dreieck, 2 Quadrat, 1 Raute), Fach als Zahl im Zeichen |
| `?zeichen=rom` | wie `zahl`, Fach als römische Zahl (I, II, III) |

Handheld und Rechner brauchen dieselbe Fassung wie die gedruckten Platzcodes am Regal. Die Kamera prüft bei den neuen Fassungen Farbe und Form (beide sagen die Ebene); das Fach prüft nur der Code.

- Plan und Architektur: [docs/PRD.md](docs/PRD.md)
- Handheld: `index.html` (Kamera braucht https, z. B. GitHub Pages)
- WMS am Rechner: `wms.html`
- Verbindung beider Seiten: Supabase. Einmal `supabase/setup.sql` im SQL Editor ausführen, dann auf jedem Gerät Projekt-URL und anon key eintragen (wird nur lokal gespeichert, nie im Code).
- Etiketten drucken: `python3 tools/labels.py <start.json> <ordner>` erzeugt Palettenetiketten.pdf und die Platzcodes (Code 128): A nur Text, B Farbe und Form = Fach (alt), C Form = Ebene mit Zahl, D Form = Ebene mit römischer Zahl, dazu C und D in einer Datei
- Vor jedem Push: `bun tools/version.mjs` (Versionsnummern gegen alten Browser-Cache)
- Tests: `bun tests/mark.test.mjs <ordner-mit-testbildern>` (Zeichenerkennung)

Ohne Verbindung laufen beide Seiten nur mit Daten des jeweiligen Geräts. Kein Login, keine echten Lagerdaten.
