// Testdaten. Lager mit Gängen A–S, je Gang Feld 01–10, je Feld Ebene 1–4 (unten nach oben) und Fach 1–3.
// Gang A, Feld 04–06 entspricht den gedruckten Testetiketten und dem Ablauf in Figma.
// Alles andere ist erfundener Bestand, mit festem Zufall erzeugt (bei jedem Laden gleich).

export const GAENGE = "ABCDEFGHIJKLMNOPQRS".split("");
export const FELDER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
export const EBENEN = { 1: 2.0, 2: 1.5, 3: 1.5, 4: 1.0 }; // Fachhöhe in m
export const FAECHER = [1, 2, 3];

export const code = (gang, feld, ebene, fach) => `${gang}-${String(feld).padStart(2, "0")}-${ebene}-${fach}`;

// Fester Bestand in Gang A, Feld 04–06 (wie auf den Etiketten). alter_min = vor wie vielen Minuten eingelagert.
const SZENARIO = [
  { id: "LE-008", platz: "A-04-1-1", artikel: "40218-11", hoehe: 1.80, alter_min: 1500, lieferung: "1" },
  { id: "LE-009", platz: "A-04-1-3", artikel: "30777-04", hoehe: 1.65, alter_min: 1480, lieferung: "1" },
  { id: "LE-013", platz: "A-05-2-1", artikel: "55310-02", hoehe: 1.40, alter_min: 1400, lieferung: "1" },
  { id: "LE-014", platz: "A-05-1-2", artikel: "61902-03", hoehe: 1.90, alter_min: 1380, lieferung: "1" },
  { id: "LE-015", platz: "A-06-3-2", artikel: "88120-07", hoehe: 1.20, alter_min: 1300, lieferung: "1" },
  { id: "LE-018", platz: "A-04-4-1", artikel: "72450-01", hoehe: 0.85, alter_min: 1450, lieferung: "1" },
  { id: "LE-016", platz: "A-06-1-1", artikel: "40218-11", hoehe: 1.75, alter_min: 150, lieferung: "2" },
  { id: "LE-017", platz: "A-06-2-3", artikel: "30777-04", hoehe: 1.30, alter_min: 120, lieferung: "2" },
  { id: "LE-019", platz: "A-05-4-1", artikel: "72450-01", hoehe: 0.80, alter_min: 95, lieferung: "2" },
  { id: "LE-020", platz: "A-04-4-2", artikel: "72450-01", hoehe: 0.95, alter_min: 80, lieferung: "2" },
  { id: "LE-021", platz: "A-04-3-3", artikel: "55310-02", hoehe: 1.10, alter_min: 70, lieferung: "2" },
];
// Lieferung 3: wartet auf Einlagerung
const ERWARTET = [
  { id: "LE-022", artikel: "88120-07", hoehe: 1.34 },
  { id: "LE-023", artikel: "61902-03", hoehe: 1.85 },
  { id: "LE-024", artikel: "72450-01", hoehe: 0.90 },
  { id: "LE-025", artikel: "55310-02", hoehe: 1.20 },
];

function zufall(seed) { // mulberry32
  return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function bauen() {
  const plaetze = [];
  for (const g of GAENGE) for (const f of FELDER) for (const e of [1, 2, 3, 4]) for (const p of FAECHER) {
    const c = code(g, f, e, p);
    plaetze.push({ code: c, gang: g, feld: f, ebene: e, pos: p, hmax: EBENEN[e], barcode: c, belegt: null });
  }
  const byCode = Object.fromEntries(plaetze.map(p => [p.code, p]));
  const paletten = [];
  for (const s of SZENARIO) {
    byCode[s.platz].belegt = s.id;
    paletten.push({ id: s.id, barcode: s.id, artikel: s.artikel, hoehe_erwartet: s.hoehe, lieferung: s.lieferung, status: "eingelagert", gescannt: s.platz, alter_min: s.alter_min });
  }
  for (const e of ERWARTET) paletten.push({ id: e.id, barcode: e.id, artikel: e.artikel, hoehe_erwartet: e.hoehe, lieferung: "3", status: "erwartet", gescannt: null, alter_min: null });

  // Erfundener Bestand. Gang A, Feld 04–06 bleibt wie oben.
  // Gang A, Feld 01–03 ist voll: so landen die Paletten der Lieferung 3 in Feld 04–06,
  // also auf den gedruckten Etiketten, und LE-024 (0,90 m) wie im Ablauf auf A-04-4-3.
  const rnd = zufall(20261207);
  const artikel = ["40218-11", "30777-04", "55310-02", "61902-03", "88120-07", "72450-01", "19003-05", "66871-02"];
  let n = 1000;
  for (const s of plaetze) {
    if (s.gang === "A" && s.feld >= 4 && s.feld <= 6) continue;
    const voll = s.gang === "A" && s.feld <= 3;
    if (!voll && rnd() > 0.3) continue;
    const id = "LE-" + (++n);
    const hoehe = Math.round((s.hmax * (0.55 + rnd() * 0.4)) * 100) / 100;
    s.belegt = id;
    paletten.push({ id, barcode: id, artikel: artikel[Math.floor(rnd() * artikel.length)], hoehe_erwartet: hoehe, lieferung: null, status: "eingelagert", gescannt: s.code, alter_min: 2000 + Math.floor(rnd() * 40000) });
  }
  return { plaetze, paletten };
}

const D = bauen();
export const PLAETZE = D.plaetze;
export const PALETTEN = D.paletten;
