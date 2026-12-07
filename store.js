// Speicher für v1: nur auf diesem Gerät (localStorage).
// v2 tauscht diese Datei gegen eine geteilte Datenbank, die Schnittstelle bleibt gleich.
import { PLAETZE, PALETTEN } from "./daten.js";

const KEY = "einlagerung-v1";

export function fresh() {
  const now = Date.now();
  const slots = {};
  for (const p of PLAETZE) slots[p.code] = { ...p, reserviert: null, pruefen: false };
  const pallets = {};
  for (const p of PALETTEN) {
    const q = {
      ...p,
      hoehe: p.status === "eingelagert" ? p.hoehe_erwartet : null,
      geplant: p.gescannt || null,
      pruefen: false, hinweis: "", grund: "",
      ts: p.alter_min != null ? now - p.alter_min * 60000 : null,
    };
    delete q.alter_min;
    pallets[p.id] = q;
  }
  return { slots, pallets, events: [] };
}

export function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.slots && s.pallets && Array.isArray(s.events)) return s;
  } catch (e) { /* leer oder gesperrt */ }
  const s = fresh(); save(s); return s;
}

export function save(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* privater Modus: dann nur im Speicher */ }
}

export function reset() { const s = fresh(); save(s); return s; }
