// Platzvorschlag. Regeln mit Punkten, die eine KI-Planung simulieren:
//   passt in der Höhe (wenig Luft verschwendet), gleiche SN im selben Feld, Umschlag (A vorne/unten, C hinten/oben),
//   Haltbarkeit (früheres MHD einer SN → gut erreichbar). Liefert den besten Platz und die Gründe in Worten.
import { ARTIKEL, GAENGE, ZONE } from "./daten.js";

const fmtM = v => (Math.round(v * 100) / 100).toFixed(2).replace(".", ",") + " m";
const gangIdx = g => Math.max(0, GAENGE.indexOf(g));
const ff = f => String(f).padStart(2, "0");

// Wie viele Paletten derselben SN stehen (oder sind unterwegs) je Feld, und deren frühestes MHD.
function gruppen(slots, pallets) {
  const g = {};
  for (const p of Object.values(pallets)) {
    const code = p.status === "eingelagert" ? p.gescannt : p.status === "unterwegs" ? p.geplant : null;
    const s = code && slots[code]; if (!s || !p.artikel) continue;
    const k = s.gang + "-" + s.feld + "|" + p.artikel;
    const e = g[k] || (g[k] = { n: 0, mhd: null });
    e.n++;
    if (p.mhd && (!e.mhd || p.mhd < e.mhd)) e.mhd = p.mhd;
  }
  return g;
}

export function bewerten(slot, p, grp) {
  const h = p.hoehe != null ? p.hoehe : (p.hoehe_erwartet || 0);
  if (slot.hmax < h) return null;
  const art = ARTIKEL[p.artikel] || {};
  let punkte = 0; const gruende = [];
  const luft = slot.hmax - h;
  punkte -= luft * 10;
  gruende.push(`Fach ${fmtM(slot.hmax)} für ${fmtM(h)}, ${Math.round(luft * 100)} cm Luft`);
  const same = grp[slot.gang + "-" + slot.feld + "|" + p.artikel];
  if (same && same.n) {
    punkte += 6 + 2 * Math.min(same.n, 3);
    gruende.push(`Gleiche SN schon ${same.n}× in Feld ${ff(slot.feld)}`);
    if (p.mhd && same.mhd && p.mhd < same.mhd) {
      punkte += (4 - slot.ebene) * 0.6 + (3 - slot.pos) * 0.2;
      gruende.push("MHD früher als der Rest dieser SN: gut erreichbar (zuerst raus)");
    }
  }
  const weg = gangIdx(slot.gang) + slot.feld;
  if (art.klasse === "A") {
    punkte -= weg * 0.6 + (slot.ebene - 1) * 1.5;
    gruende.push("Schnelldreher: nah am Eingang und unten");
  } else if (art.klasse === "C") {
    punkte += weg * 0.2 + (slot.ebene - 1) * 0.5;
    gruende.push("Langsamdreher: eher hinten und oben, vorne bleibt frei");
  }
  return { punkte, gruende };
}

// p: Palette (artikel, hoehe/hoehe_erwartet, lieferung, mhd). exclude: Platzcodes, die nicht in Frage kommen.
export function vorschlag(slots, pallets, p, exclude = []) {
  const zone = ZONE[p.lieferung] || null;
  const grp = gruppen(slots, pallets);
  let best = null;
  for (const s of Object.values(slots)) {
    if (s.belegt || s.reserviert || exclude.includes(s.code)) continue;
    if (zone && s.gang !== zone) continue;
    const b = bewerten(s, p, grp);
    if (!b) continue;
    if (!best || b.punkte > best.punkte + 1e-9 || (Math.abs(b.punkte - best.punkte) < 1e-9 && s.code < best.code)) best = { code: s.code, ...b };
  }
  if (best && zone) best.gruende.unshift(`Lieferung ${p.lieferung} wird in Gang ${zone} eingelagert`);
  return best;
}
