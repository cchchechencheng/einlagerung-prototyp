# einlagerung-prototyp

Funktionsmodell für die Einlagerung im Lager: Handheld (Handy) und später WMS (Rechner).
Platzetiketten mit Farbe = Ebene und Form = Fach (Dreieck 1, Kreis 2, Quadrat 3), Ebene als Zahl im Zeichen.

- Plan und Architektur: [docs/PRD.md](docs/PRD.md)
- Handheld: `index.html` (Kamera braucht https, z. B. GitHub Pages)
- WMS am Rechner: `wms.html`
- Verbindung beider Seiten: Supabase. Einmal `supabase/setup.sql` im SQL Editor ausführen, dann auf jedem Gerät Projekt-URL und anon key eintragen (wird nur lokal gespeichert, nie im Code).
- Etiketten drucken: `python3 tools/labels.py <start.json> <ordner>` erzeugt Palettenetiketten.pdf, Platzcodes-A-nur-Text.pdf und Platzcodes-B-Farbe-Form.pdf (Code 128)
- Vor jedem Push: `bun tools/version.mjs` (Versionsnummern gegen alten Browser-Cache)
- Tests: `bun tests/mark.test.mjs <ordner-mit-testbildern>` (Zeichenerkennung)

Ohne Verbindung laufen beide Seiten nur mit Daten des jeweiligen Geräts. Kein Login, keine echten Lagerdaten.
