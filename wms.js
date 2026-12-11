import { open, getConfig, setConfig } from "./store.js";
import { downloadCsv } from "./export.js";
import { ARTIKEL, LIEFERUNGEN } from "./daten.js";
import { theme, toggleTheme } from "./theme.js";
import { regal3d } from "./regal3d.js";
import { vorschlag } from "./planner.js";
import { NEU, FORM_EBENE, FORM_NAME, FORM_PFAD, SCHRIFT, fachText } from "./mark.js";

const app = document.getElementById("app");
// Zuletzt gewählte Regalansicht (Vorderansicht oder 3D) bleibt auf diesem Gerät gemerkt.
function merkeAnsicht(v) {
  try { if (v) localStorage.setItem("einlagerung-ansicht", v); else return localStorage.getItem("einlagerung-ansicht") === "3d" ? "3d" : "vorn"; } catch (e) { /* ohne Speicher: Vorderansicht */ }
  return v || "vorn";
}
const V = { filter: null, sel: null, selSlot: null, banner: "", connErr: "", gang: "A", scrollTo: null, mode: "sn", connOpen: false, page: "einlagerung", mandant: "alle", q: "", navOpen: { Wareneingang: true, Lager: true }, ansicht: merkeAnsicht(), waehle: null, merk: null };
const store = await open(() => render(), e => { V.banner = "Verbindungsproblem: " + ((e && (e.message || e.code)) || "unbekannt"); render(); });
const S = store.state;

const COL = { 4: "var(--l4)", 3: "var(--l3)", 2: "var(--l2)", 1: "var(--l1)" };
const SHAPE = { 1: "Dreieck", 2: "Kreis", 3: "Quadrat" };
const STEP = { aufgaben: "Aufgaben", palette: "Palette scannen", hoehe: "Höhe", gehe: "Gehe zu", platz: "Platz scannen", leer: "Platz belegt", fertig: "Eingelagert", verbindung: "Verbindung" };
const fmtM = v => (v == null || isNaN(v)) ? "–" : (Math.round(v * 100) / 100).toFixed(2).replace(".", ",") + " m";
const fmtT = ts => ts ? new Date(ts).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) : "";
const slots = () => Object.values(S.slots);
const pallets = () => Object.values(S.pallets);

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "text") el.textContent = v;
    else if (k === "value") el.value = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.appendChild(typeof k === "string" || typeof k === "number" ? document.createTextNode(String(k)) : k);
  }
  return el;
}
// Neue Zeichen (siehe mark.js): die Ebene hat neben der Farbe auch eine Form.
function ebenenForm(e) {
  const NS = "http://www.w3.org/2000/svg";
  const el = document.createElementNS(NS, "svg"); el.setAttribute("viewBox", "0 0 100 100"); el.setAttribute("class", "eform"); el.setAttribute("aria-hidden", "true");
  const pf = document.createElementNS(NS, "path"); pf.setAttribute("d", FORM_PFAD[FORM_EBENE[e]] || FORM_PFAD.quadrat); pf.setAttribute("fill", COL[e] || "var(--line)");
  el.appendChild(pf); return el;
}
const lvl = e => h("span", { class: "lvl" }, NEU ? ebenenForm(e) : h("i", { style: "background:" + (COL[e] || "var(--line)") }), String(e));

function pills(p) {
  const out = [h("span", { class: "pill " + (p.status || ""), text: p.status === "problem" ? "Problem" : (p.status || "–") })];
  if (p.pruefen) out.push(" ", h("span", { class: "pill pruefen", text: "prüfen" }));
  return out;
}

// Was ein Fach zeigt: gleiche Angaben für die Vorderansicht (Zelle mit Text) und die 3D-Ansicht (Quader).
function zelle(s) {
  const selP = V.sel && S.pallets[V.sel];
  const isSel = (selP && (selP.geplant === s.code || selP.gescannt === s.code)) || V.selSlot === s.code;
  // Im Regal steht die SN (was liegt hier); die Palettennummer steht im Hinweis und in den Details.
  const pal = id => (id && id !== "unbekannt" && S.pallets[id]) || null;
  const pb = pal(s.belegt), pr = pal(s.reserviert);
  let cls = "cell", main = "", sub = "";
  const p0 = pb || pr;
  if (s.belegt || s.reserviert) {
    if (s.belegt === "unbekannt") { main = "unbekannt"; cls += " occ"; }
    else if (V.mode === "umschlag" && p0) { const k = (ARTIKEL[p0.artikel] || {}).klasse || "?"; main = k + " " + ({ A: "schnell", B: "mittel", C: "langsam" }[k] || ""); sub = p0.artikel; cls += " u-" + k; }
    else if (V.mode === "mhd" && p0) { const d = tage(p0.mhd); main = d == null ? "ohne MHD" : "noch " + d + " T"; sub = d == null ? p0.artikel : datum(p0.mhd); cls += " " + mhdKlasse(d); }
    else { main = (p0 && p0.artikel) || s.belegt || s.reserviert; if (s.belegt) cls += " occ"; }
    if (!s.belegt && s.reserviert) { cls += " res"; sub = "reserviert"; }
  }
  if (s.pruefen) { cls += " chk"; sub = "prüfen"; }
  // Platz von Hand wählen: mögliche Fächer bleiben klar, alle anderen treten zurück; markiert ist nur das gewählte Ziel
  const W = V.waehle, wp = W && S.pallets[W.pid];
  let kand = false, aus = false;
  if (wp) { kand = !hindernis(s, wp) && s.code !== wp.geplant; aus = !kand && s.code !== wp.geplant; cls += kand ? " kand" : aus ? " aus" : ""; }
  const gewaehlt = wp ? s.code === W.ziel : isSel;
  if (gewaehlt) cls += " sel";
  const wer = p => p ? "SN " + (p.artikel || "–") + ", Palette " + p.id : "";
  const label = s.code + ": " + (s.belegt ? (s.belegt === "unbekannt" ? "belegt, Palette unbekannt" : "belegt, " + wer(pb)) : s.reserviert ? "reserviert, " + wer(pr) : "frei") + (s.pruefen ? ", prüfen" : "") + ", Fachhöhe " + fmtM(s.hmax);
  return { cls, main, sub, label, isSel: gewaehlt, p0, kand, aus };
}
// Höhe, mit der geplant wird: gemessen, sonst die erwartete
const hoeheVon = p => p.hoehe != null ? p.hoehe : (p.hoehe_erwartet || 0);
// Warum eine Palette nicht auf einen Platz kann (in Worten); null = sie passt.
function hindernis(s, p) {
  if (s.belegt) return "belegt";
  if (s.reserviert && s.reserviert !== p.id) return "für " + s.reserviert + " reserviert";
  if (s.hmax < hoeheVon(p)) return "zu niedrig, " + fmtM(s.hmax) + " für " + fmtM(hoeheVon(p));
  return null;
}
// Das Büro legt den Platz fest. Steht in der Datenbank, das Handheld zeigt den neuen Platz sofort.
function zuweisen(p, code) {
  const neu = S.slots[code]; if (!neu || hindernis(neu, p)) return;
  const plan = vorschlag(S.slots, S.pallets, p);
  const alt = p.geplant && S.slots[p.geplant];
  if (alt && alt.reserviert === p.id) alt.reserviert = null;
  neu.reserviert = p.id; p.geplant = code; p.hinweis = "";
  if (p.status === "problem") p.status = p.hoehe != null ? "unterwegs" : "erfasst";
  p.grund = "Vom Büro zugewiesen" + (plan && plan.code !== code ? "; Der Plan hätte " + plan.code + " gewählt" : "");
  log("zugewiesen", p.id, code, "vom Büro" + (alt && alt.code !== code ? ", vorher " + alt.code : ""));
  store.commit();
  V.waehle = null; V.sel = p.id; V.selSlot = null; V.gang = neu.gang; V.scrollTo = code;
  if (store.mode !== "geteilt") p.hinweis = "Nicht verbunden: dieser Platz gilt nur auf diesem Rechner, das Handheld sieht ihn nicht.";
  render();
}
function waehlLeiste() {
  const W = V.waehle, p = W && S.pallets[W.pid]; if (!p) return null;
  return h("div", { class: "waehl", role: "status" },
    h("div", null,
      h("p", { text: W.ziel ? "Palette " + p.id + " auf " + W.ziel + " legen?" : "Platz für Palette " + p.id + " wählen: ein freies Fach anklicken, in das " + fmtM(hoeheVon(p)) + " passen." }),
      W.fehler ? h("p", { class: "err", text: W.fehler }) : null),
    h("div", { class: "actions" },
      W.ziel ? h("button", { class: "btn primary", id: "waehl-ok", onclick: () => zuweisen(p, W.ziel) }, "Zuweisen") : null,
      h("button", { class: "btn", id: "waehl-ab", onclick: () => { V.waehle = null; render(); } }, "Abbrechen")));
}
function fachWaehlen(s) {
  if (V.waehle) {
    const p = S.pallets[V.waehle.pid], grund = p && hindernis(s, p);
    if (!p) V.waehle = null;
    else if (grund) { V.waehle.ziel = null; V.waehle.fehler = s.code + " geht nicht: " + grund + "."; }
    else { V.waehle.ziel = s.code; V.waehle.fehler = ""; }
    return render();
  }
  if (s.belegt && s.belegt !== "unbekannt") { V.sel = s.belegt; V.selSlot = null; }
  else if (s.reserviert) { V.sel = s.reserviert; V.selSlot = null; }
  else { V.sel = null; V.selSlot = s.code; }
  merken(V.sel);
  render();
}
// Klick neben die Fächer hebt die Auswahl auf. Beim Platzwählen fällt nur das angeklickte Ziel weg, die Aufgabe bleibt offen.
function auswahlAufheben() {
  if (V.waehle) { if (!V.waehle.ziel && !V.waehle.fehler) return; V.waehle.ziel = null; V.waehle.fehler = ""; return render(); }
  if (!V.sel && !V.selSlot) return;
  V.sel = null; V.selSlot = null; render();
}
// Die zuletzt gewählte Palette, die noch nicht eingelagert ist, bleibt gemerkt: klickt man danach ein freies Fach an,
// bietet das Fach an, sie dorthin zu legen (ohne Umweg über „Platz ändern“).
function merken(id) { const p = id && S.pallets[id]; if (p) V.merk = p.status !== "eingelagert" ? p.id : null; }
function deskCell(s) {
  const z = zelle(s);
  return h("button", { class: z.cls, id: "c-" + s.code, title: z.label, "aria-label": z.label, onclick: () => fachWaehlen(s) },
    h("span", { class: "cell-main", text: z.main }), z.sub ? h("span", { class: "cell-sub", text: z.sub }) : null);
}
// 3D: je Fach Farbe (wie die Zelle), Höhe der Palette und Zustand
function regal3dDaten(gang) {
  return { gang, onPick: code => { const s = S.slots[code]; if (s) fachWaehlen(s); }, onLeer: auswahlAufheben,
    faecher: slots().filter(s => s.gang === gang).map(s => {
      const z = zelle(s), p = z.p0;
      const hoehe = p ? (p.hoehe != null ? p.hoehe : p.hoehe_erwartet) : s.belegt ? s.hmax * 0.7 : null;
      return { code: s.code, feld: s.feld, ebene: s.ebene, pos: s.pos, hmax: s.hmax, cls: z.cls, label: z.label, hoehe, belegt: !!s.belegt, res: !s.belegt && !!s.reserviert, chk: !!s.pruefen, sel: z.isSel, kand: z.kand, aus: z.aus };
    }) };
}
function gangList() {
  const gaenge = [...new Set(slots().map(s => s.gang))].sort();
  return h("nav", { class: "gaenge", "aria-label": "Gänge" }, gaenge.map(g => {
    const ss = slots().filter(s => s.gang === g);
    const occ = ss.filter(s => s.belegt).length;
    const busy = ss.some(s => s.reserviert || s.pruefen);
    return h("button", { class: "gang" + (V.gang === g ? " on" : ""), "aria-pressed": String(V.gang === g), "aria-label": "Gang " + g + ", " + occ + " von " + ss.length + " Plätzen belegt" + (busy ? ", offene Vorgänge" : ""), onclick: () => { V.gang = g; V.scrollTo = null; render(); } },
      h("b", { text: g }), h("span", { class: "gang-occ", text: Math.round(occ / ss.length * 100) + " %" }),
      h("span", { class: "gang-bar" }, h("i", { style: "width:" + Math.round(occ / ss.length * 100) + "%" })),
      busy ? h("span", { class: "gang-dot" }) : null);
  }));
}
function regal(gang) {
  const ss = slots().filter(s => s.gang === gang);
  const felder = [...new Set(ss.map(s => s.feld))].sort((a, b) => a - b);
  const ebenen = [...new Set(ss.map(s => s.ebene))].sort((a, b) => b - a);
  const posn = [...new Set(ss.map(s => s.pos))].sort((a, b) => a - b);
  const by = Object.fromEntries(ss.map(s => [s.feld + "-" + s.ebene + "-" + s.pos, s]));
  return h("div", { class: "regal-scroll", id: "regal-scroll", tabindex: "0", "aria-label": "Regal Gang " + gang + ", seitlich scrollen" },
    h("div", { class: "regal-grid", style: "grid-template-columns: " + (NEU ? 88 : 76) + "px repeat(" + felder.length + ", max-content)" },
      h("div", { class: "rg-corner" }),
      felder.map(f => h("div", { class: "rg-feld", text: "Feld " + String(f).padStart(2, "0") })),
      ebenen.map(e => [
        h("div", { class: "rg-lab" }, NEU ? ebenenForm(e) : h("i", { style: "background:" + COL[e] }), h("span", { text: "Ebene" }), h("b", { text: String(e) })),
        felder.map(f => h("div", { class: "rg-fach" }, posn.map(pn => { const s = by[f + "-" + e + "-" + pn]; return s ? deskCell(s) : h("div", { class: "cell" }); })))
      ])));
}
function tage(iso) { if (!iso) return null; const heute = new Date(); heute.setHours(0, 0, 0, 0); return Math.round((new Date(iso + "T00:00:00") - heute) / 86400000); }
function datum(iso) { if (!iso) return ""; const [y, m, d] = iso.split("-"); return d + "." + m + "." + y.slice(2); }
function mhdKlasse(d) { return d == null ? "h-none" : d < 30 ? "h-krit" : d < 90 ? "h-bald" : "h-ok"; }
function legend() {
  const base = [h("span", null, h("i", { class: "res" }), "reserviert"), h("span", null, h("i", { class: "chk" }), "prüfen"), h("span", null, h("i", { class: "free" }), "frei")];
  if (V.mode === "umschlag") return h("div", { class: "legend" }, h("span", null, h("i", { class: "u-A" }), "A schnell"), h("span", null, h("i", { class: "u-B" }), "B mittel"), h("span", null, h("i", { class: "u-C" }), "C langsam"), base);
  if (V.mode === "mhd") return h("div", { class: "legend" }, h("span", null, h("i", { class: "h-krit" }), "unter 30 Tage"), h("span", null, h("i", { class: "h-bald" }), "unter 90 Tage"), h("span", null, h("i", { class: "h-ok" }), "länger"), h("span", null, h("i", { class: "h-none" }), "ohne MHD"), base);
  return h("div", { class: "legend" }, h("span", null, h("i", { class: "occ" }), "belegt (SN)"), base);
}
function ansichtSwitch() {
  const opts = [["vorn", "Vorderansicht"], ["3d", "3D"]];
  return h("div", { class: "seg", role: "group", "aria-label": "Ansicht des Regals" }, opts.map(([k, l]) => h("button", { "aria-pressed": String(V.ansicht === k), onclick: () => { V.ansicht = merkeAnsicht(k); render(); } }, l)));
}
function modeSwitch() {
  const opts = [["sn", "SN"], ["umschlag", "Umschlag"], ["mhd", "Haltbarkeit"]];
  return h("div", { class: "seg", role: "group", "aria-label": "Anzeige im Regal" }, opts.map(([k, l]) => h("button", { "aria-pressed": String(V.mode === k), onclick: () => { V.mode = k; render(); } }, l)));
}
function selectPallet(id) {
  V.sel = id; V.selSlot = null; merken(id);
  const p = S.pallets[id]; const code = p && (p.gescannt || p.geplant);
  if (code && S.slots[code]) { V.gang = S.slots[code].gang; V.scrollTo = code; }
  render();
}

function detail() {
  if (V.selSlot) {
    const s = S.slots[V.selSlot]; if (!s) return null;
    const mp = V.merk && S.pallets[V.merk] && S.pallets[V.merk].status !== "eingelagert" ? S.pallets[V.merk] : null;
    const frei = !s.belegt && !s.reserviert;
    const grund = mp && frei ? hindernis(s, mp) : null;
    const kids = [h("div", { class: "det-main" },
      h("h2", { text: s.code }),
      h("dl", { class: "detail" },
        h("dt", { text: "Fachhöhe" }), h("dd", { text: fmtM(s.hmax) }),
        h("dt", { text: "Zeichen" }), h("dd", null, NEU
          ? h("span", { class: "zeichen-text" }, ebenenForm(s.ebene), " ", FORM_NAME[FORM_EBENE[s.ebene]] + " mit ", h("span", { style: "font-family:" + SCHRIFT, text: fachText(s.pos) }))
          : [lvl(s.ebene), " ", SHAPE[s.pos] || ""]),
        h("dt", { text: "Zustand" }), h("dd", { text: s.belegt === "unbekannt" ? "Belegt, Palette unbekannt" : s.belegt ? "Belegt: " + s.belegt : s.reserviert ? "Reserviert für " + s.reserviert : "Frei" })),
      s.belegt === "unbekannt" ? h("div", { class: "actions" },
        h("button", { class: "btn primary", onclick: () => { s.belegt = null; s.pruefen = false; log("geprueft", null, s.code, "ist leer"); store.commit(); render(); } }, "Geprüft: leer"),
        h("button", { class: "btn", onclick: () => { s.pruefen = false; log("geprueft", null, s.code, "bleibt belegt"); store.commit(); render(); } }, "Geprüft: belegt")) : null,
      mp && frei ? (grund
        ? h("p", { class: "muted", text: "Palette " + mp.id + " passt hier nicht: " + grund + "." })
        : h("div", { class: "actions" }, h("button", { class: "btn primary", id: "hierher", onclick: () => zuweisen(mp, s.code) }, "Palette " + mp.id + " hierher legen"))) : null)];
    return h("div", { class: "det" }, kids);
  }
  const p = V.sel && S.pallets[V.sel];
  if (!p) return h("div", { class: "det empty" }, h("p", { class: "muted", text: "Palette links in der Liste oder im Regal anklicken." }));
  const art = ARTIKEL[p.artikel] || {};
  const foto = fotoVon(p);
  return h("div", { class: "det" },
    h("div", { class: "foto" + (foto ? " mit" : "") }, foto ? h("img", { src: foto.bild, alt: "Foto der Palette vom Handheld" }) : h("span", { text: "Foto vom Handheld" }), h("b", { text: p.hoehe != null ? "≈ " + fmtM(p.hoehe) : "–" })),
    h("div", { class: "det-main" },
      h("div", { class: "pane-head" }, h("div", null, h("h2", { text: "SN " + (p.artikel || "–") }), h("p", { class: "muted sub", text: (art.name || "") + (art.name ? ", " : "") + "Palette " + p.id })), h("div", null, pills(p))),
      h("dl", { class: "detail" },
        h("dt", { text: "Umschlag" }), h("dd", { text: art.klasse ? art.klasse + ", etwa " + art.proWoche + " Paletten pro Woche" : "–" }),
        h("dt", { text: "MHD" }), h("dd", { text: p.mhd ? datum(p.mhd) + ", noch " + tage(p.mhd) + " Tage" : "ohne MHD" }),
        h("dt", { text: "Höhe" }), h("dd", { text: p.hoehe != null ? fmtM(p.hoehe) + ", am Handheld bestätigt" : fmtM(p.hoehe_erwartet) + ", erwartet" }),
        foto && foto.hoehe_ki != null ? [h("dt", { text: "Foto" }), h("dd", { text: "geschätzt " + fmtM(foto.hoehe_ki) + (foto.grund ? ": " + foto.grund : "") })] : null,
        h("dt", { text: "Platz" }), h("dd", { text: p.gescannt ? p.gescannt + (p.pruefen ? ", vermutet" : ", gescannt") : p.geplant ? p.geplant + ", geplant" : "–" }),
        p.grund ? [h("dt", { text: "Warum hier" }), h("dd", null, h("ul", { class: "why" }, p.grund.split("; ").map(g => h("li", { text: g }))))] : null,
        p.hinweis ? [h("dt", { text: "Hinweis" }), h("dd", { text: p.hinweis })] : null),
      p.pruefen || p.status !== "eingelagert" ? h("div", { class: "actions" },
        p.pruefen ? h("button", { class: "btn primary", onclick: () => {
          p.pruefen = false; p.hinweis = "";
          if (p.gescannt && S.slots[p.gescannt]) S.slots[p.gescannt].pruefen = false;
          log("geprueft", p.id, p.gescannt, "Platz bestätigt"); store.commit(); render();
        } }, "Platz bestätigen") : null,
        // Noch nicht eingelagert: das Büro kann den Platz selbst festlegen (im Regal anklicken)
        p.status !== "eingelagert" ? h("button", { class: "btn", id: "platz-waehlen", onclick: () => {
          V.waehle = { pid: p.id, ziel: null, fehler: "" };
          if (p.geplant && S.slots[p.geplant]) V.gang = S.slots[p.geplant].gang;
          render();
        } }, p.geplant ? "Platz ändern" : "Platz von Hand wählen") : null) : null));
}
function log(typ, palette, platz, ergebnis) { S.events.push({ ts: Date.now(), typ, palette, platz, ergebnis }); }
// Foto der Höhenmessung vom Handheld: wird erst geholt, wenn die Palette gewählt ist, und neu, wenn sich Höhe oder Status ändern.
const fotos = {};
function fotoVon(p) {
  const stand = (p.hoehe == null ? "" : p.hoehe) + "|" + p.status;
  const alt = fotos[p.id];
  if (!alt || alt.stand !== stand) {
    const e = fotos[p.id] = { stand, foto: alt ? alt.foto : null };
    const holen = nochmal => store.fotoLaden(p.id).then(f => {
      if (fotos[p.id] !== e) return;
      if (!f && nochmal && p.hoehe != null) return setTimeout(() => holen(false), 2500); // das Foto kommt manchmal kurz nach der Höhe an
      const neu = JSON.stringify(f) !== JSON.stringify(e.foto);
      e.foto = f;
      if (neu && V.sel === p.id) render();
    }).catch(() => {});
    holen(true);
  }
  const f = fotos[p.id].foto;
  return f && typeof f.bild === "string" && f.bild.startsWith("data:image/") ? f : null;
}

// Testzugang: klein oben rechts, nur zum Einrichten. Gehört nicht zur gezeigten Oberfläche.
function connectButton() {
  const cfg = getConfig() || {};
  const on = store.mode === "geteilt";
  return h("div", { class: "conn" },
    h("button", { class: "conn-btn", "aria-expanded": String(!!V.connOpen), title: on ? "Verbunden" : "Nicht verbunden", "aria-label": on ? "Verbindung: verbunden" : "Verbindung: nicht verbunden", onclick: () => { V.connOpen = !V.connOpen; render(); } }, h("span", { class: "dot" + (on ? " on" : "") })),
    V.connOpen ? h("div", { class: "conn-pop" },
      h("p", { class: "muted", text: on ? "Verbunden. Daten kommen live vom Handheld." : "Nicht verbunden: nur Daten dieses Rechners." }),
      h("input", { type: "text", id: "cfg-url", class: "field", placeholder: "https://….supabase.co", value: cfg.url || "", autocomplete: "off", spellcheck: "false" }),
      h("input", { type: "password", id: "cfg-key", class: "field", placeholder: "Schlüssel", value: cfg.key || "", autocomplete: "off" }),
      V.connErr ? h("p", { class: "err", text: V.connErr }) : null,
      h("div", { class: "actions" },
        h("button", { class: "btn primary", onclick: () => {
          const url = document.getElementById("cfg-url").value.trim(), key = document.getElementById("cfg-key").value.trim();
          if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) || key.length < 20) { V.connErr = "Projekt-URL wie https://abcd.supabase.co und Schlüssel eintragen."; return render(); }
          setConfig({ url: url.replace(/\/$/, ""), key }); location.reload();
        } }, "Verbinden"),
        on ? h("button", { class: "btn", onclick: () => { setConfig(null); location.reload(); } }, "Trennen") : null),
      // Testdaten auf den Start zurück: verbunden für alle Geräte, sonst nur für diesen Rechner
      V.resetFrage
        ? h("div", { class: "actions" },
            h("button", { class: "link warn", id: "reset-ja", onclick: async () => { V.resetFrage = false; V.sel = null; V.selSlot = null; V.waehle = null; V.merk = null; await store.reset(); render(); } }, on ? "Ja, für alle Geräte zurücksetzen" : "Ja, zurücksetzen"),
            h("button", { class: "link", onclick: () => { V.resetFrage = false; render(); } }, "Abbrechen"))
        : h("button", { class: "link", id: "reset", onclick: () => { V.resetFrage = true; render(); } }, "Testdaten zurücksetzen")) : null);
}

// Navigation: oben das Globale (Mandant, Suche, Sync), links wo man im System ist (Bereich → Seite).
// Nur Einlagerung und Regalansicht sind gebaut; der Rest zeigt, wie das ganze System gegliedert wäre.
const NAV = [
  { gruppe: "Wareneingang", items: [["anlieferungen", "Anlieferungen", false], ["einlagerung", "Einlagerung", true]] },
  { gruppe: "Lager", items: [["regal", "Regalansicht", true], ["bestand", "Bestand", false]] },
  { gruppe: "Warenausgang", items: [["kommissionierung", "Kommissionierung", false], ["versand", "Versand", false]] },
  { gruppe: "Stammdaten", items: [["artikel", "Artikel (SN)", false], ["plaetze", "Lagerplätze", false]] },
];
function sidenav() {
  return h("nav", { class: "sidenav", "aria-label": "Bereiche" }, NAV.map(g => {
    const offen = V.navOpen[g.gruppe] ?? g.items.some(([k]) => k === V.page);
    return h("div", { class: "nav-group" },
      h("button", { class: "nav-l1", "aria-expanded": String(!!offen), onclick: () => { V.navOpen[g.gruppe] = !offen; render(); } },
        h("span", { class: "chev", "aria-hidden": "true", text: offen ? "▾" : "▸" }), g.gruppe),
      offen ? h("div", { class: "nav-l2" }, g.items.map(([k, l]) =>
        h("button", { class: "nav-item" + (V.page === k ? " on" : ""), "aria-current": V.page === k ? "page" : null, onclick: () => { V.page = k; render(); } }, l))) : null);
  }));
}
function leerSeite() {
  const name = (NAV.flatMap(g => g.items).find(([k]) => k === V.page) || [, V.page])[1];
  return h("div", { class: "workspace single" }, h("section", { class: "col-right" }, h("div", { class: "zone leer-seite" },
    h("h1", { text: name }),
    h("p", { class: "muted", text: "Dieser Bereich ist im Prototyp nicht ausgearbeitet." }),
    h("button", { class: "btn", onclick: () => { V.page = "einlagerung"; render(); } }, "Zur Einlagerung"))));
}
const mandantVon = p => (p.lieferung && LIEFERUNGEN[p.lieferung] && LIEFERUNGEN[p.lieferung].mandant) || null;
function topbar(handTxt) {
  return h("header", { class: "appbar" },
    h("b", { class: "brand", text: "Lagerverwaltung" }),
    h("input", { type: "search", id: "suche", class: "top-search", placeholder: "Suche: SN, Palette, Platz", value: V.q, "aria-label": "Suche nach SN, Palette oder Platz", oninput: e => { V.q = e.target.value; render(); } }),
    h("div", { class: "appbar-right" },
      h("span", { class: "live" }, h("span", { class: "muted", text: "Handheld" }), h("b", { text: handTxt })),
      h("button", { class: "theme-btn", title: theme() === "dark" ? "Hell anzeigen" : "Dunkel anzeigen", "aria-label": theme() === "dark" ? "Hell anzeigen" : "Dunkel anzeigen", onclick: () => { toggleTheme(); render(); } }, theme() === "dark" ? "☀" : "☾"),
      connectButton()));
}
function paletteRows() {
  const q = V.q.trim().toUpperCase();
  let rows = pallets();
  if (V.mandant !== "alle") rows = rows.filter(p => mandantVon(p) === V.mandant);
  if (q) rows = rows.filter(p => [p.artikel, p.id, p.gescannt, p.geplant].some(v => v && String(v).toUpperCase().includes(q)));
  else if (V.filter !== "alle") rows = rows.filter(p => p.lieferung === V.filter);
  const order = { problem: 0, erfasst: 1, unterwegs: 2, erwartet: 3, eingelagert: 4 };
  rows.sort((a, b) => (b.pruefen ? 1 : 0) - (a.pruefen ? 1 : 0) || (order[a.status] ?? 9) - (order[b.status] ?? 9) || a.id.localeCompare(b.id));
  return rows;
}
function einlagerungPage() {
  const liefs = [...new Set(pallets().filter(p => V.mandant === "alle" || mandantVon(p) === V.mandant).map(p => p.lieferung).filter(Boolean))].sort();
  if (V.filter == null || (V.filter !== "alle" && !liefs.includes(V.filter))) V.filter = liefs.length ? liefs[liefs.length - 1] : "alle";
  const rows = paletteRows();
  const events = [...S.events].sort((a, b) => b.ts - a.ts).slice(0, 60);
  const done = rows.filter(p => p.status === "eingelagert").length;
  const L = LIEFERUNGEN[V.filter];
  const titel = V.q.trim() ? "Suche „" + V.q.trim() + "“" : V.filter === "alle" ? "Gesamter Bestand" : "Lieferung " + V.filter;
  const unter = (L && !V.q.trim() ? L.kanal + ", Ankunft " + L.ankunft + ". " : "") + rows.length + " Paletten, " + done + " eingelagert";
  return h("div", { class: "workspace" },
    h("aside", { class: "col-left", "aria-label": "Paletten" },
      h("div", { class: "col-head" },
        h("div", { class: "row-between" },
          h("h1", { text: titel }),
          V.q.trim() ? null : h("select", { id: "lief", "aria-label": "Andere Lieferung wählen", onchange: e => { if (e.target.value) { V.filter = e.target.value; render(); } } },
            h("option", { value: "", selected: true, disabled: true, hidden: true }, "Wechseln"),
            liefs.filter(l => l !== V.filter).map(l => h("option", { value: l }, "Lieferung " + l)),
            V.filter !== "alle" ? h("option", { value: "alle" }, "Gesamter Bestand") : null)),
        h("p", { class: "muted", text: unter })),
      h("div", { class: "col-scroll", id: "list-scroll" }, h("table", null,
        h("thead", null, h("tr", null, ["SN", "Palette", "Höhe", "Platz", "Status"].map(t => h("th", { text: t })))),
        h("tbody", null, rows.length ? rows.slice(0, 600).map(p => h("tr", { class: "trow" + (V.sel === p.id ? " sel" : ""), onclick: () => selectPallet(p.id) },
          h("td", { class: "sn", text: p.artikel || "–" }), h("td", { class: "muted", text: p.id }),
          h("td", null, p.hoehe != null ? fmtM(p.hoehe) : h("span", { class: "faint", text: fmtM(p.hoehe_erwartet) })),
          h("td", { text: p.gescannt || p.geplant || "–" }), h("td", null, pills(p))))
          : h("tr", null, h("td", { colspan: "5", class: "muted", text: "Keine Paletten." }))))),
      h("details", { class: "verlauf" },
        h("summary", null, "Verlauf (" + S.events.length + ")"),
        h("div", { class: "log" }, events.length ? events.map(e => h("div", null, h("time", { text: fmtT(e.ts) }), h("span", { text: [e.palette, e.platz, e.ergebnis].filter(Boolean).join("  ") })))
          : h("p", { class: "muted", text: "Noch nichts passiert." })),
        h("button", { class: "link", onclick: () => downloadCsv(S.events) }, "Als CSV exportieren"))),
    h("section", { class: "col-right" }, regalZone(), h("div", { class: "zone zone-detail", id: "detail-scroll" }, detail())));
}
function regalZone() {
  return h("div", { class: "zone zone-regal" },
    h("div", { class: "pane-head" }, h("div", { class: "head-left" }, h("h2", { text: "Regal Gang " + V.gang }), ansichtSwitch()), modeSwitch()),
    legend(),
    waehlLeiste(),
    h("div", { class: "lager" }, gangList(), h("div", { class: "regal-wrap", onclick: e => { if (!e.target.closest("button.cell, .regal3d")) auswahlAufheben(); } }, V.ansicht === "3d" ? regal3d(regal3dDaten(V.gang)) : regal(V.gang))));
}
function regalPage() {
  return h("div", { class: "workspace single" },
    h("section", { class: "col-right" }, regalZone(), h("div", { class: "zone zone-detail", id: "detail-scroll" }, detail())));
}
function view() {
  const sess = S.session;
  const handTxt = store.mode !== "geteilt" ? "nicht verbunden" : sess ? (STEP[sess.schritt] || sess.schritt || "–") + (sess.palette ? ", " + sess.palette : "") + (sess.schritt === "gehe" || sess.schritt === "platz" ? (z => z ? " → " + z : "")((S.pallets[sess.palette] || {}).geplant || sess.ziel) : "") : "–";
  return h("div", { class: "app" },
    topbar(handTxt),
    V.banner ? h("p", { class: "banner flat", text: V.banner }) : null,
    h("div", { class: "shell" }, sidenav(), h("main", { class: "content" }, V.page === "regal" ? regalPage() : V.page === "einlagerung" ? einlagerungPage() : leerSeite())));
}
function render() {
  const old = document.getElementById("regal-scroll");
  const keep = old ? { left: old.scrollLeft, gang: old.getAttribute("aria-label") } : null;
  const ls = document.getElementById("list-scroll"); const listTop = ls ? ls.scrollTop : 0;
  const ae = document.activeElement; const focusId = ae && ae.id && app.contains(ae) ? ae.id : null;
  const caret = focusId && ae.selectionStart != null ? ae.selectionStart : null;
  app.replaceChildren(view());
  if (focusId) { const el = document.getElementById(focusId); if (el) { el.focus(); try { if (caret != null) el.setSelectionRange(caret, caret); } catch (e) { /* select */ } } }
  const ls2 = document.getElementById("list-scroll"); if (ls2) ls2.scrollTop = listTop;
  const sc = document.getElementById("regal-scroll");
  if (!sc) return;
  if (V.scrollTo) {
    const cell = document.getElementById("c-" + V.scrollTo);
    if (cell) sc.scrollLeft = Math.max(0, cell.offsetLeft - sc.clientWidth / 2 + cell.offsetWidth / 2);
    V.scrollTo = null;
  } else if (keep && keep.gang === sc.getAttribute("aria-label")) sc.scrollLeft = keep.left;
}
document.addEventListener("keydown", e => { if (e.key === "Escape" && V.waehle) { V.waehle = null; render(); } });
render();
