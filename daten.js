// Testdaten. Lager mit Gängen A–S, je Gang Feld 01–10, je Feld Ebene 1–4 (unten nach oben) und Fach 1–3.
// Eingang (Wareneingang) liegt vorne bei Gang A, Feld 01. Weg zu einem Fach = Gang-Nummer + Feld.
// Gang A, Feld 04–06 entspricht den gedruckten Testetiketten und dem Ablauf in Figma.
// Der übrige Bestand ist erfunden, aber nach den Planungsregeln eingeräumt (fester Zufall, bei jedem Laden gleich).

// Wird bei jeder Änderung der Testdaten hochgezählt: Geräte ohne Verbindung laden dann neu.
export const DATENSTAND = "2026-12-07c";

export const GAENGE = "ABCDEFGHIJKLMNOPQRS".split("");
export const FELDER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
export const EBENEN = { 1: 2.0, 2: 1.5, 3: 1.5, 4: 1.0 }; // Fachhöhe in m
export const FAECHER = [1, 2, 3];
export const code = (gang, feld, ebene, fach) => `${gang}-${String(feld).padStart(2, "0")}-${ebene}-${fach}`;

// Stammdaten je SN. klasse: A = Schnelldreher, B = mittel, C = Langsamdreher. haltbarTage: null = kein MHD.
export const ARTIKEL = {
  "40218": { name: "Kaffeebohnen 1 kg", klasse: "A", proWoche: 34, haltbarTage: 365 },
  "30777": { name: "Toilettenpapier 8 Rollen", klasse: "A", proWoche: 41, haltbarTage: null },
  "88120": { name: "Waschmittel 5 kg", klasse: "A", proWoche: 29, haltbarTage: 730 },
  "19003": { name: "Nudeln 500 g", klasse: "A", proWoche: 31, haltbarTage: 540 },
  "55310": { name: "Olivenöl 0,75 l", klasse: "B", proWoche: 12, haltbarTage: 540 },
  "61902": { name: "Katzenstreu 10 l", klasse: "B", proWoche: 14, haltbarTage: null },
  "72450": { name: "Druckerpapier A4", klasse: "B", proWoche: 9, haltbarTage: null },
  "66871": { name: "Haferflocken 500 g", klasse: "B", proWoche: 11, haltbarTage: 300 },
  "90412": { name: "Schrauben M8", klasse: "C", proWoche: 2, haltbarTage: null },
  "33015": { name: "Ersatzfilter", klasse: "C", proWoche: 3, haltbarTage: null },
  "47720": { name: "Gartenerde 40 l", klasse: "C", proWoche: 1, haltbarTage: null },
  "58100": { name: "Weihnachtsdeko", klasse: "C", proWoche: 1, haltbarTage: null },
};
// Anlieferungen: Mandant und Kanal je Lieferung (erfunden).
export const LIEFERUNGEN = {
  "1": { mandant: "Mandant A", kanal: "B2B", ankunft: "gestern" },
  "2": { mandant: "Mandant A", kanal: "gemischt", ankunft: "heute früh" },
  "3": { mandant: "Mandant B", kanal: "B2B", ankunft: "heute" },
};
// Stück je Palette: aus der Palettennummer abgeleitet (fester Wert, ohne den übrigen Zufall zu verschieben).
export function stueck(id) {
  let x = 0; for (const c of String(id)) x = (x * 31 + c.charCodeAt(0)) >>> 0;
  return 12 + (x % 9) * 6;
}

// Welche Lieferung in welchem Gang eingelagert wird (Tor beim Gang).
export const ZONE = { "3": "A" };

const TAG = 86400000;
const HEUTE = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); })();
const iso = t => new Date(t).toISOString().slice(0, 10);

// Fester Bestand in Gang A, Feld 04–06 (wie auf den Etiketten). alter_min = vor wie vielen Minuten eingelagert.
const SZENARIO = [
  { id: "LE-008", platz: "A-04-1-1", artikel: "40218", hoehe: 1.80, alter_min: 1500, lieferung: "1", mhdTage: 210 },
  { id: "LE-009", platz: "A-04-1-3", artikel: "30777", hoehe: 1.65, alter_min: 1480, lieferung: "1" },
  { id: "LE-013", platz: "A-05-2-1", artikel: "55310", hoehe: 1.40, alter_min: 1400, lieferung: "1", mhdTage: 320 },
  { id: "LE-014", platz: "A-05-1-2", artikel: "61902", hoehe: 1.90, alter_min: 1380, lieferung: "1" },
  { id: "LE-015", platz: "A-06-3-2", artikel: "88120", hoehe: 1.20, alter_min: 1300, lieferung: "1", mhdTage: 600 },
  { id: "LE-018", platz: "A-04-4-1", artikel: "72450", hoehe: 0.85, alter_min: 1450, lieferung: "1" },
  { id: "LE-016", platz: "A-06-1-1", artikel: "40218", hoehe: 1.75, alter_min: 150, lieferung: "2", mhdTage: 330 },
  { id: "LE-017", platz: "A-06-2-3", artikel: "30777", hoehe: 1.30, alter_min: 120, lieferung: "2" },
  { id: "LE-019", platz: "A-05-4-1", artikel: "72450", hoehe: 0.80, alter_min: 95, lieferung: "2" },
  { id: "LE-020", platz: "A-04-4-2", artikel: "72450", hoehe: 0.95, alter_min: 80, lieferung: "2" },
  { id: "LE-021", platz: "A-04-3-3", artikel: "55310", hoehe: 1.10, alter_min: 70, lieferung: "2", mhdTage: 480 },
];
// Lieferung 3: wartet auf Einlagerung
const ERWARTET = [
  { id: "LE-022", artikel: "88120", hoehe: 1.34, mhdTage: 690 },
  { id: "LE-023", artikel: "61902", hoehe: 1.85 },
  { id: "LE-024", artikel: "72450", hoehe: 0.90 },
  { id: "LE-025", artikel: "55310", hoehe: 1.20, mhdTage: 500 },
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
  const paletten = [], mhd = {};
  for (const s of SZENARIO) {
    byCode[s.platz].belegt = s.id;
    paletten.push({ id: s.id, barcode: s.id, artikel: s.artikel, hoehe_erwartet: s.hoehe, lieferung: s.lieferung, status: "eingelagert", gescannt: s.platz, alter_min: s.alter_min, grund: "" });
    if (s.mhdTage) mhd[s.id] = iso(HEUTE + s.mhdTage * TAG);
  }
  for (const e of ERWARTET) {
    paletten.push({ id: e.id, barcode: e.id, artikel: e.artikel, hoehe_erwartet: e.hoehe, lieferung: "3", status: "erwartet", gescannt: null, alter_min: null, grund: "" });
    if (e.mhdTage) mhd[e.id] = iso(HEUTE + e.mhdTage * TAG);
  }

  // Erfundener Bestand nach den Planungsregeln:
  //  je Feld eine SN (gleiche Ware beisammen); Weg kurz → Schnelldreher (A), lang → Langsamdreher (C);
  //  A eher unten, C eher oben; innerhalb einer SN liegt das früheste MHD unten vorne (zuerst raus).
  //  Gang A, Feld 01–03 ist voll: so landen die Paletten der Lieferung 3 in Feld 04–06 (gedruckte Etiketten).
  //  In Gang A kommen die SN der Lieferung 3 sonst nicht vor, damit deren Vorschläge in Feld 04–06 bleiben.
  const rnd = zufall(20261207);
  const nachKlasse = { A: [], B: [], C: [] };
  for (const [sn, a] of Object.entries(ARTIKEL)) nachKlasse[a.klasse].push(sn);
  const lieferung3 = new Set(ERWARTET.map(e => e.artikel));
  const ebenenFaktor = { A: { 1: 1.25, 2: 1.15, 3: 0.75, 4: 0.5 }, B: { 1: 1, 2: 1, 3: 1, 4: 1 }, C: { 1: 0.6, 2: 0.85, 3: 1.15, 4: 1.35 } };
  const dichte = { A: 0.7, B: 0.55, C: 0.4 };
  let n = 1000, dreh = 0;
  for (const g of GAENGE) for (const f of FELDER) {
    if (g === "A" && f >= 4 && f <= 6) continue;
    const weg = GAENGE.indexOf(g) + f;
    const klasse = weg <= 7 ? "A" : weg <= 16 ? "B" : "C";
    let kandidaten = nachKlasse[klasse];
    if (g === "A") kandidaten = kandidaten.filter(sn => !lieferung3.has(sn));
    if (!kandidaten.length) kandidaten = Object.keys(ARTIKEL).filter(sn => !lieferung3.has(sn));
    const sn = kandidaten[(dreh++) % kandidaten.length];
    const art = ARTIKEL[sn];
    const voll = g === "A" && f <= 3;
    const feldPlaetze = plaetze.filter(s => s.gang === g && s.feld === f);
    const belegt = feldPlaetze.filter(s => voll || rnd() < Math.min(0.97, dichte[klasse] * ebenenFaktor[klasse][s.ebene]));
    // Paletten für dieses Feld erzeugen, dann nach MHD sortiert auf die Plätze verteilen (unten vorne zuerst)
    const neu = belegt.map(s => {
      const alter = 2000 + Math.floor(rnd() * 40000);
      const rest = art.haltbarTage ? Math.max(6, Math.floor(art.haltbarTage * (0.05 + rnd() * 0.9))) : null;
      return { alter, rest, hoeheAnteil: 0.55 + rnd() * 0.4 };
    });
    neu.sort((a, b) => (a.rest ?? 1e9) - (b.rest ?? 1e9));
    const ordnung = [...belegt].sort((a, b) => a.ebene - b.ebene || a.pos - b.pos);
    ordnung.forEach((s, i) => {
      const x = neu[i];
      const id = "LE-" + (++n);
      s.belegt = id;
      const gruende = [`SN ${sn} gebündelt in Feld ${String(f).padStart(2, "0")}`,
        klasse === "A" ? "Schnelldreher: nah am Eingang und unten" : klasse === "C" ? "Langsamdreher: hinten und oben, vorne bleibt frei" : "Mittlerer Umschlag: mittlere Lage"];
      if (x.rest != null) gruende.push("Früheres MHD liegt weiter unten und vorne (zuerst raus)");
      paletten.push({ id, barcode: id, artikel: sn, hoehe_erwartet: Math.round(s.hmax * x.hoeheAnteil * 100) / 100, lieferung: null, status: "eingelagert", gescannt: s.code, alter_min: x.alter, grund: gruende.join("; ") });
      if (x.rest != null) mhd[id] = iso(HEUTE + x.rest * TAG);
    });
  }
  return { plaetze, paletten, mhd };
}

const D = bauen();
export const PLAETZE = D.plaetze;
export const PALETTEN = D.paletten;
export const MHD = D.mhd; // Palette → MHD (JJJJ-MM-TT); kommt aus den Stammdaten, nicht aus der Datenbank
