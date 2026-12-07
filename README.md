# einlagerung-prototyp

Funktionsmodell für die Einlagerung im Lager: Handheld (Handy) und später WMS (Rechner).
Platzetiketten mit Farbe = Ebene und Form = Fach (Dreieck 1, Kreis 2, Quadrat 3), Ebene als Zahl im Zeichen.

- Plan und Architektur: [docs/PRD.md](docs/PRD.md)
- Handheld: `index.html` (Kamera braucht https, z. B. GitHub Pages)
- Etiketten drucken: `python3 tools/labels.py <start.json> Testcodes.pdf` (Code 128)
- Tests: `bun tests/mark.test.mjs <ordner-mit-testbildern>` (Zeichenerkennung)

Stand v1: Daten nur auf dem Gerät, Protokoll als CSV exportierbar. Kein Login, keine echten Lagerdaten.
