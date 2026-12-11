import { open, getConfig, setConfig } from "./store.js";
import { Scanner, verkleinern } from "./camera.js";
import { ARTIKEL } from "./daten.js";
import { analyzeMark, NEU, FORM_EBENE, FORM_FACH, FORM_NAME, FORM_PFAD, FORM_MITTE, SCHRIFT, formVon, fachText, imZeichen, zeichenName, schriftGroesse } from "./mark.js";
import { vorschlag } from "./planner.js";
import { theme, toggleTheme } from "./theme.js";
import { downloadCsv } from "./export.js";

const app = document.getElementById("app");
const H = { step: "aufgaben", pid: null, err: "", note: "", cands: [], b: null, edit: false, confirmReset: false, banner: "" };
// Solange ein Livebild läuft, wird bei Änderungen von außen nicht neu gezeichnet (das Bild würde neu starten).
const camStep = () => H.step === "palette" || H.step === "platz" || (H.step === "hoehe" && H.foto && H.foto.phase === "kamera");
const kameraMoeglich = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
// Platz, der dem Menschen am Handheld gerade gezeigt wird. Ändert das Büro ihn, muss das auffallen.
let zielGezeigt = null;
function fernAenderung() {
  const p = H.pid && S.pallets[H.pid];
  if (p && (H.step === "gehe" || H.step === "platz") && zielGezeigt && p.geplant && p.geplant !== zielGezeigt) {
    H.note = "Das Büro hat den Platz geändert."; buzz([80, 60, 80]);
    return go("gehe");
  }
  if (!camStep()) render();
}
const store = await open(
  () => fernAenderung(),
  e => { H.banner = "Verbindungsproblem: " + ((e && (e.message || e.code)) || "unbekannt"); if (!camStep()) render(); }
);
const S = store.state;

const COL = { 4: "var(--l4)", 3: "var(--l3)", 2: "var(--l2)", 1: "var(--l1)" };
const norm = v => String(v == null ? "" : v).trim().toUpperCase();
const fmtM = v => (v == null || isNaN(v)) ? "–" : (Math.round(v * 100) / 100).toFixed(2).replace(".", ",") + " m";
const parseM = s => { const n = parseFloat(String(s).replace(",", ".")); return isNaN(n) ? null : n; };
const slots = () => Object.values(S.slots);
const pallets = () => Object.values(S.pallets);
const slotByCode = v => { v = norm(v); return slots().find(s => norm(s.barcode || s.code) === v) || slots().find(s => norm(s.code) === v); };
const palByCode = v => { v = norm(v); return pallets().find(p => norm(p.barcode || p.id) === v) || pallets().find(p => norm(p.id) === v); };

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
const SVGNS = "http://www.w3.org/2000/svg";
function svg(tag, attrs, ...kids) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null) el.setAttribute(k, v);
  kids.forEach(k => k && el.appendChild(k));
  return el;
}

// Zeichen auf dem Platzcode. Alt: Form = Fach, Ebene als Zahl. Neu: Form = Ebene, Fach als Zahl (siehe mark.js).
// Die Farbe sagt in beiden Fassungen die Ebene.
function markSvg(pos, ebene, opt = {}) {
  const col = COL[ebene] || "var(--line)";
  const outline = !!opt.outline;
  const form = formVon(pos, ebene) || "quadrat";
  const common = outline
    ? { fill: "none", stroke: col, "stroke-width": opt.solid ? 7 : 5, "stroke-dasharray": opt.solid ? null : "10 7", "stroke-linejoin": "round" }
    : { fill: col };
  const kids = [svg("path", { d: FORM_PFAD[form], ...common })];
  if (!outline) {
    const text = imZeichen(pos, ebene), gr = schriftGroesse(text);
    const t = svg("text", { x: 50, y: (FORM_MITTE[form] + gr * 0.34).toFixed(1), "text-anchor": "middle", "font-size": gr, "font-weight": 700, "font-family": SCHRIFT, fill: ebene === 2 ? "#fff" : "#111" });
    t.textContent = text; kids.push(t);
  }
  return svg("svg", { viewBox: "0 0 100 100", class: opt.cls || "mark", "aria-label": zeichenName(pos, ebene) }, ...kids);
}

/* ---------- Protokoll ---------- */
function log(typ, palette, platz, ergebnis) {
  S.events.push({ ts: Date.now(), typ, palette: palette || null, platz: platz || null, ergebnis: ergebnis || "" });
  if (S.events.length > 5000) S.events.splice(0, S.events.length - 5000);
}
const commit = () => { store.commit(); };

/* ---------- Regeln ---------- */
function candidates(B, exclude) {
  const stored = pallets().filter(p => p.status === "eingelagert" && p.gescannt && p.gescannt !== B.code && p.id !== exclude)
    .map(p => ({ p, s: S.slots[p.gescannt] })).filter(x => x.s && x.s.gang === B.gang);
  stored.sort((a, b) => (b.p.ts || 0) - (a.p.ts || 0));
  const recent = stored.slice(0, 5);
  const dist = s => Math.abs(s.feld - B.feld) * 3 + Math.abs(s.ebene - B.ebene) * 2 + Math.abs(s.pos - B.pos);
  recent.sort((a, b) => dist(a.s) - dist(b.s) || (b.p.ts || 0) - (a.p.ts || 0));
  return recent.slice(0, 3);
}

/* ---------- Schritte ---------- */
function go(step) {
  if (step !== H.step) stopCam();
  H.step = step; H.err = ""; H.edit = false; render();
  const p = H.pid && S.pallets[H.pid];
  zielGezeigt = p && (step === "gehe" || step === "platz") ? p.geplant : null;
  store.setSession({ schritt: step, palette: H.pid, ziel: p ? p.geplant : null, hinweis: H.note });
}
function onPallet(v) {
  if (!v) return;
  const p = palByCode(v);
  if (!p) { H.err = "„" + v + "“ ist keine bekannte Palette."; return render(); }
  if (p.status === "eingelagert") { H.err = p.id + " ist schon eingelagert (" + p.gescannt + ")."; return render(); }
  buzz();
  H.pid = p.id; H.note = "";
  log("palette", p.id, null, "gescannt");
  if (p.status === "unterwegs" && p.geplant && p.hoehe != null) { commit(); return go("gehe"); }
  p.status = "erfasst"; commit();
  H.foto = { phase: kameraMoeglich() ? "kamera" : "ohne", bild: null, klein: null, est: null, hinweis: "" };
  go("hoehe");
}
// Foto ist da (aus der Kamera oder aus einer Datei): verkleinern, zur Schätzung schicken, Ergebnis zeigen.
async function fotoAuswerten(bild) {
  const p = S.pallets[H.pid]; if (!p || !bild) return;
  const lauf = H.foto = { phase: "sende", bild, klein: null, est: null, hinweis: "" };
  H.edit = false; H.err = ""; render();
  try { lauf.klein = await verkleinern(bild, 640, 0.7); } catch (e) { lauf.klein = null; }
  const art = ARTIKEL[p.artikel] || {};
  const r = await store.hoeheSchaetzen({ bild: bild.replace(/^data:image\/jpeg;base64,/, ""), artikel: p.artikel || "", name: art.name || "" });
  if (H.foto !== lauf || lauf.abbruch || H.step !== "hoehe") return; // inzwischen abgebrochen oder weitergegangen
  if (r && r.ok && r.hoehe != null) lauf.est = r;
  else lauf.hinweis = r && r.ok ? "Auf dem Foto war keine Höhe zu erkennen." + (r.grund ? " " + r.grund : "") : (r && r.text) || "Die Schätzung ist fehlgeschlagen.";
  lauf.phase = "fertig"; render();
}
function fotoAufnehmen() {
  const bild = scanner && scanner.ready ? scanner.still(1280, 0.82) : null;
  if (!bild) { H.err = "Die Kamera liefert noch kein Bild."; return render(); }
  stopCam(); buzz();
  fotoAuswerten(bild);
}
function fotoNeu() { stopCam(); H.foto = { phase: kameraMoeglich() ? "kamera" : "ohne", bild: null, klein: null, est: null, hinweis: "" }; H.edit = false; H.err = ""; render(); }
let hoeheLaeuft = false;
async function confirmHeight(hgt) {
  if (!S.pallets[H.pid]) return go("aufgaben");
  if (hgt == null || hgt <= 0 || hgt > 3) { H.err = "Bitte eine Höhe zwischen 0,1 und 3 m eingeben."; return render(); }
  if (hoeheLaeuft) return;
  // Erst den aktuellen Stand holen: hat das Büro inzwischen einen Platz festgelegt, gilt der.
  hoeheLaeuft = true;
  try { await store.auffrischen(H.pid); } finally { hoeheLaeuft = false; }
  const p = S.pallets[H.pid]; if (!p || H.step !== "hoehe") return;
  p.hoehe = hgt;
  // Foto und Schätzung festhalten: das Büro sieht beides in den Details, das Protokoll zeigt Schätzung und bestätigten Wert.
  const f = H.foto;
  if (f && f.klein) {
    const e = f.est;
    store.fotoSpeichern(p.id, { bild: f.klein, hoehe_ki: e ? e.hoehe : null, grund: e ? e.grund : "", sicher: e ? e.sicher : "", modell: e ? e.modell : "" });
    log("foto", p.id, null, e ? "geschätzt " + fmtM(e.hoehe) + " (" + e.sicher + "), bestätigt " + fmtM(hgt) : "ohne Schätzung, bestätigt " + fmtM(hgt));
  }
  H.foto = null;
  const vorher = p.geplant && S.slots[p.geplant];
  // Vom Leitstand vorläufig übernommener Platz bleibt, wenn die gemessene Höhe passt.
  if (vorher && vorher.reserviert === p.id && !vorher.belegt && vorher.hmax >= hgt) {
    p.status = "unterwegs"; p.grund = (p.grund ? p.grund + "; " : "") + "Höhe gemessen: passt, vorläufiger Platz bestätigt";
    log("hoehe", p.id, vorher.code, fmtM(hgt) + " bestätigt, vorläufiger Platz passt");
    commit(); return go("gehe");
  }
  if (vorher && vorher.reserviert === p.id) vorher.reserviert = null;
  const v = vorschlag(S.slots, S.pallets, p);
  const slot = v && S.slots[v.code];
  if (!slot) { p.status = "problem"; p.hinweis = "Kein passender Platz frei"; log("hoehe", p.id, null, "kein Platz frei für " + fmtM(hgt)); commit(); H.err = "Kein passender Platz frei."; return render(); }
  slot.reserviert = p.id; p.status = "unterwegs"; p.geplant = slot.code;
  p.grund = v.gruende.join("; ");
  log("hoehe", p.id, slot.code, fmtM(hgt) + " bestätigt");
  commit(); go("gehe");
}
function storeAt(p, s, how) {
  s.belegt = p.id; s.reserviert = null;
  p.status = "eingelagert"; p.gescannt = s.code; p.ts = Date.now();
  log("platz", p.id, s.code, how);
  commit(); buzz([60, 40, 60]); go("fertig");
}
function startBelegt() {
  const p = S.pallets[H.pid]; const B = p && S.slots[p.geplant]; if (!B) return;
  H.b = B.code;
  H.cands = candidates(B, p.id).map(x => ({ pid: x.p.id, code: x.s.code }));
  log("belegt", p.id, B.code, "Platz belegt gemeldet");
  commit(); go("leer");
}
function newTarget(p, exclude, prefer) {
  if (prefer && S.slots[prefer] && !S.slots[prefer].belegt && S.slots[prefer].hmax >= (p.hoehe || 0)) {
    p.grund = "Platz ist frei geworden: die dort gebuchte Palette steht vermutlich auf dem belegten Platz";
    return prefer;
  }
  const v = vorschlag(S.slots, S.pallets, p, exclude);
  if (v) p.grund = v.gruende.join("; ");
  return v && v.code;
}
function pickEmpty(c) {
  const p = S.pallets[H.pid], B = S.slots[H.b], Sx = S.slots[c.code], Px = S.pallets[c.pid];
  if (!p || !B || !Sx || !Px) return go("aufgaben");
  Px.gescannt = B.code; Px.geplant = B.code; Px.pruefen = true; Px.hinweis = "Vermutlich auf " + B.code + " statt " + Sx.code;
  B.belegt = Px.id; B.reserviert = null; B.pruefen = true;
  Sx.belegt = null;
  const target = newTarget(p, [B.code], Sx.code);
  log("leer_gewaehlt", p.id, Sx.code, B.code + " vermutlich " + Px.id);
  if (!target) { p.status = "problem"; p.geplant = null; commit(); H.err = "Kein anderer passender Platz frei."; return render(); }
  S.slots[target].reserviert = p.id; p.geplant = target;
  p.hinweis = B.code + " war belegt, vermutlich von " + Px.id;
  H.note = "Auf " + B.code + " steht vermutlich " + Px.id;
  commit(); go("gehe");
}
function noneEmpty() {
  const p = S.pallets[H.pid], B = S.slots[H.b]; if (!p || !B) return go("aufgaben");
  B.belegt = "unbekannt"; B.reserviert = null; B.pruefen = true;
  const target = newTarget(p, [B.code], null);
  log("keiner_leer", p.id, B.code, "Palette unbekannt");
  if (!target) { p.status = "problem"; p.geplant = null; commit(); H.err = "Kein anderer passender Platz frei."; return render(); }
  S.slots[target].reserviert = p.id; p.geplant = target; p.hinweis = B.code + " war belegt, Palette unbekannt";
  H.note = B.code + " ist gemeldet";
  commit(); go("gehe");
}
function weiter() {
  H.pid = null; H.note = ""; H.cands = []; H.b = null;
  go(pallets().some(p => p.status === "erwartet") ? "palette" : "aufgaben");
}
function buzz(p) { try { navigator.vibrate && navigator.vibrate(p || 80); } catch (e) { /* egal */ } }

/* ---------- Kamera ---------- */
let scanner = null, camOn = false, loopTimer = null, camState = {};
function stopCam() {
  camOn = false; clearTimeout(loopTimer);
  if (scanner) scanner.stop();
}
async function startCam(video, mode) {
  scanner = new Scanner(video);
  camState = { mode, codeAt: 0, markAt: 0, firstCodeAt: 0, lastWrong: "", lastWrongAt: 0, lastMarkWrongAt: 0 };
  try { await scanner.start(); camOn = true; if (mode !== "foto") loop(); }
  catch (e) {
    if (mode === "foto") { if (H.step === "hoehe" && H.foto && H.foto.phase === "kamera") { H.foto.phase = "ohne"; H.foto.hinweis = "Kamera nicht verfügbar. Im Browser die Kamera erlauben oder ein Foto aus einer Datei wählen."; render(); } return; }
    const box = document.querySelector(".cam-hint");
    if (box) box.textContent = "Kamera nicht verfügbar. Im Browser die Kamera erlauben oder den Code eintippen.";
    const cam = document.querySelector(".cam"); if (cam) cam.classList.add("off");
  }
}
function loop() {
  if (!camOn) return;
  tick().catch(() => {}).finally(() => { if (camOn) loopTimer = setTimeout(loop, 150); });
}
async function tick() {
  if (!scanner || !scanner.ready) return;
  const frameEl = document.querySelector(".frame"); if (!frameEl) return;
  const fr = frameEl.getBoundingClientRect();
  const pad = 0.06;
  const roi = scanner.toVideo({ left: fr.left - fr.width * pad, top: fr.top - fr.height * pad, width: fr.width * (1 + 2 * pad), height: fr.height * (1 + 2 * pad) });
  if (!roi) return;
  const hint = document.querySelector(".cam-hint");
  if (camState.mode === "palette") {
    const code = await scanner.readCode(roi);
    if (code && camOn && H.step === "palette") onPallet(code);
    return;
  }
  // Platz: Zeichen im Ring und Code im Rahmen
  const p = S.pallets[H.pid]; const target = p && S.slots[p.geplant]; if (!target) return;
  const now = Date.now();
  const ringEl = document.querySelector(".ring");
  let markOk = false, markSeen = null;
  if (ringEl) {
    const rr = ringEl.getBoundingClientRect();
    const grow = 0.25;
    const mroi = scanner.toVideo({ left: rr.left - rr.width * grow, top: rr.top - rr.height * grow, width: rr.width * (1 + 2 * grow), height: rr.height * (1 + 2 * grow) });
    if (mroi) {
      const m = analyzeMark(scanner.pixels(mroi, 96));
      if (m.level) markSeen = m;
      // Alt prüft die Kamera Farbe (Ebene) und Form (Fach). Neu sagen Farbe und Form beide die Ebene; das Fach prüft nur der Code.
      markOk = m.level === target.ebene && m.form === formVon(target.pos, target.ebene);
      if (markOk) camState.markAt = now;
      ringEl.classList.toggle("ok", now - camState.markAt < 700);
      if (m.level && m.shape && !markOk && now - camState.lastMarkWrongAt > 4000) {
        camState.lastMarkWrongAt = now;
        log("zeichen_falsch", p.id, target.code, "gesehen Ebene " + m.level + " " + (FORM_NAME[m.form] || "?"));
        commit();
      }
    }
  }
  const code = await scanner.readCode(roi);
  if (!camOn || H.step !== "platz") return;
  const markRecent = now - camState.markAt < 700;
  if (code) {
    const s = slotByCode(code);
    if (s && s.code === target.code) {
      if (!camState.firstCodeAt) camState.firstCodeAt = now;
      if (markRecent) return storeAt(p, target, "Code und Zeichen");
      if (hint) hint.textContent = "Code stimmt. Jetzt das Zeichen in die Form bringen.";
      if (now - camState.firstCodeAt > 2000) { const b = document.getElementById("ohne"); if (b) b.hidden = false; }
      return;
    }
    if (now - camState.lastWrongAt > 2500 || camState.lastWrong !== code) {
      camState.lastWrong = code; camState.lastWrongAt = now;
      log("platz_falsch", p.id, s ? s.code : code, "geplant " + target.code);
      commit(); buzz([200]);
    }
    if (hint) hint.textContent = s ? "Falscher Platz: " + s.code + ". Gesucht: " + target.code + "." : "Unbekannter Code: " + code;
    hint && hint.classList.add("warn");
    return;
  }
  if (hint) {
    hint.classList.remove("warn");
    hint.textContent = markRecent ? "Zeichen passt. Code im Rahmen halten." :
      markSeen && markSeen.shape ? "Anderes Zeichen. Gesucht: Ebene " + target.ebene + ", " + FORM_NAME[formVon(target.pos, target.ebene)] + "." :
      "Etikett in den Rahmen, Zeichen in die Form.";
  }
}

/* ---------- Ansichten ---------- */
function screen(title, back, body, foot, right) {
  return h("div", { class: "screen" },
    h("header", { class: "top" }, back ? h("button", { class: "back", "aria-label": "Zurück", onclick: back }, "‹") : null, h("h1", { text: title }), right || null),
    h("main", { class: "body" }, body),
    foot ? h("footer", { class: "foot" }, foot) : null);
}
function manualEntry(id, onValue) {
  const inp = h("input", { type: "text", id, class: "field", placeholder: "Code eintippen", autocomplete: "off", autocapitalize: "characters", spellcheck: "false",
    onkeydown: e => { if (e.key === "Enter") { e.preventDefault(); const v = inp.value.trim(); inp.value = ""; onValue(v); } } });
  return h("details", { class: "manual" }, h("summary", null, "Code eintippen"),
    h("div", { class: "row" }, inp, h("button", { class: "btn", onclick: () => { const v = inp.value.trim(); inp.value = ""; onValue(v); } }, "OK")));
}
function camView(mode, target) {
  const video = h("video", { class: "cam-video", playsinline: true, muted: true, autoplay: true });
  const overlay = h("div", { class: "overlay" },
    h("div", { class: "frame" + (mode === "platz" ? " label" : "") },
      mode === "platz" && target ? h("div", { class: "ring" }, markSvg(target.pos, target.ebene, { outline: true, cls: "ring-dash" }), markSvg(target.pos, target.ebene, { outline: true, solid: true, cls: "ring-solid" })) : null));
  const cam = h("div", { class: "cam" }, video, overlay, h("div", { class: "cam-hint", text: mode === "palette" ? "Palettenetikett in den Rahmen." : "Etikett in den Rahmen, Zeichen in die Form." }));
  setTimeout(() => startCam(video, mode), 0);
  return cam;
}
function fotoCam() {
  const video = h("video", { class: "cam-video", playsinline: true, muted: true, autoplay: true });
  const cam = h("div", { class: "cam" }, video, h("div", { class: "cam-hint", text: "Ganze Palette ins Bild: Boden und Oberkante." }));
  setTimeout(() => startCam(video, "foto"), 0);
  return cam;
}
// Foto aus einer Datei: für Geräte ohne Livebild und zum Ausprobieren am Rechner.
function fotoDatei(text) {
  const inp = h("input", { type: "file", accept: "image/*", capture: "environment", class: "datei", "aria-label": text,
    onchange: async e => { const d = e.target.files && e.target.files[0]; if (!d) return; try { stopCam(); fotoAuswerten(await verkleinern(d, 1280, 0.82)); } catch (x) { H.err = "Dieses Bild lässt sich nicht lesen."; render(); } } });
  return h("label", { class: "link datei-wahl" }, text, inp);
}
// Kleine Form ohne Ziffer und ohne Farbe: zeigt unter der Regalkarte, welches Fach welche Form hat (alte Fassung).
function formSvg(pos, on) {
  return svg("svg", { viewBox: "0 0 100 100", class: "rack-form" + (on ? " on" : "") }, svg("path", { d: FORM_PFAD[FORM_FACH[pos]] }));
}
// Neue Fassung: die Form gehört zur Ebene und steht links neben der Zeile, in der Farbe der Ebene.
function ebenenForm(e) {
  return svg("svg", { viewBox: "0 0 100 100", class: "rack-eform" }, svg("path", { d: FORM_PFAD[FORM_EBENE[e]], fill: COL[e] }));
}
function rackMap(gang, marks) {
  const all = slots().filter(s => s.gang === gang);
  const onE = new Set(), onF = new Set(), onP = new Set();
  Object.keys(marks).forEach(c => { const s = S.slots[c]; if (s) { onE.add(s.ebene); onF.add(s.feld); onP.add(s.feld + "-" + s.pos); } });
  // Auf dem Handy nur die Felder rund um die markierten Plätze zeigen (mindestens drei).
  const alleFelder = [...new Set(all.map(s => s.feld))].sort((a, b) => a - b);
  let lo = Math.min(...onF) - 1, hi = Math.max(...onF) + 1;
  if (!isFinite(lo)) { lo = alleFelder[0]; hi = alleFelder[2]; }
  while (hi - lo < 2) { if (lo > alleFelder[0]) lo--; else hi++; }
  if (lo < alleFelder[0]) { hi += alleFelder[0] - lo; lo = alleFelder[0]; }
  if (hi > alleFelder[alleFelder.length - 1]) { lo = Math.max(alleFelder[0], lo - (hi - alleFelder[alleFelder.length - 1])); hi = alleFelder[alleFelder.length - 1]; }
  const ss = all.filter(s => s.feld >= lo && s.feld <= hi);
  const felder = [...new Set(ss.map(s => s.feld))].sort((a, b) => a - b);
  const ebenen = [...new Set(ss.map(s => s.ebene))].sort((a, b) => b - a);
  const posn = [...new Set(ss.map(s => s.pos))].sort((a, b) => a - b);
  return h("div", { class: "rack" },
    h("div", { class: "rack-gang", text: "Gang " + gang }),
    ebenen.map(e => h("div", { class: "rack-row" },
      h("div", { class: "rack-lab" + (onE.has(e) ? " on" : "") }, NEU ? ebenenForm(e) : h("i", { style: "background:" + COL[e] }), String(e)),
      felder.map(f => h("div", { class: "rack-feld" + (onF.has(f) && onE.has(e) ? " on" : "") },
        posn.map(pn => { const s = ss.find(x => x.feld === f && x.ebene === e && x.pos === pn); const m = s && marks[s.code];
          return h("div", { class: "rack-cell" + (m ? " " + m.kind : "") }, m && m.label ? m.label : ""); }))))),
    // Wie auf den Platzcodes. Alt: links die Farbe der Ebene, unten die Form des Fachs.
    // Neu: links Farbe und Form der Ebene, unten die Zahl des Fachs.
    h("div", { class: "rack-formen", "aria-hidden": "true" }, h("span"), felder.map(f => h("div", { class: "rack-form-feld" }, posn.map(pn => {
      const an = onP.has(f + "-" + pn);
      return h("span", null, NEU ? h("b", { class: "rack-zahl" + (an ? " on" : ""), style: "font-family:" + SCHRIFT, text: fachText(pn) }) : formSvg(pn, an));
    })))),
    h("div", { class: "rack-foot" }, h("span"), felder.map(f => h("span", { class: onF.has(f) ? "on" : "", text: String(f).padStart(2, "0") }))));
}
function view() {
  const st = H.step; const p = H.pid && S.pallets[H.pid];
  const err = H.err ? h("p", { class: "err", text: H.err }) : null;
  if (st === "aufgaben") {
    const open = pallets().filter(x => x.status !== "eingelagert");
    const groups = {}; open.forEach(x => { (groups[x.lieferung || "–"] = groups[x.lieferung || "–"] || []).push(x); });
    const keys = Object.keys(groups).sort();
    return screen("Aufgaben", null, [
      keys.length ? keys.map(k => h("div", { class: "card" }, h("div", { class: "card-t", text: "Einlagern" }), h("div", { class: "muted", text: "Lieferung " + k + ", " + groups[k].length + (groups[k].length === 1 ? " Palette" : " Paletten") })))
        : h("p", { class: "muted", text: "Keine Aufgabe" }),
    ], h("button", { class: "btn primary block", disabled: !keys.length, onclick: () => go("palette") }, "Starten"),
    // Testzugang: kleiner Punkt oben rechts (grün = verbunden). Gehört nicht zur gezeigten Oberfläche.
    h("button", { class: "conn-mini", "aria-label": store.mode === "geteilt" ? "Test: verbunden" : "Test: nicht verbunden", onclick: () => go("verbindung") }, h("span", { class: "dot" + (store.mode === "geteilt" ? " on" : "") })));
  }
  if (st === "verbindung") {
    const cfg = getConfig() || {};
    return screen("Test", () => go("aufgaben"), [
      h("p", { class: "muted", text: store.mode === "geteilt" ? "Verbunden: alle Geräte sehen dieselben Daten." : "Nicht verbunden: Daten nur auf diesem Gerät." }),
      h("p", { class: "muted", text: "Projekt-URL und Schlüssel aus Supabase. Sie bleiben nur auf diesem Gerät gespeichert." }),
      h("input", { type: "text", id: "cfg-url", class: "field", placeholder: "https://….supabase.co", value: cfg.url || "", autocomplete: "off", spellcheck: "false" }),
      h("input", { type: "password", id: "cfg-key", class: "field", placeholder: "Schlüssel", value: cfg.key || "", autocomplete: "off" }),
      store.mode === "geteilt" ? h("button", { class: "link warn", onclick: () => { setConfig(null); location.reload(); } }, "Trennen: nur noch dieses Gerät") : null,
      err,
      h("div", { class: "tools" },
        h("button", { class: "link", onclick: () => downloadCsv(S.events) }, "Protokoll exportieren (" + S.events.length + ")"),
        H.confirmReset
          ? h("span", { class: "row" }, h("button", { class: "link warn", onclick: async () => { H.confirmReset = false; await store.reset(); go("aufgaben"); } }, "Ja, alles zurücksetzen"), h("button", { class: "link", onclick: () => { H.confirmReset = false; render(); } }, "Abbrechen"))
          : h("button", { class: "link", onclick: () => { H.confirmReset = true; render(); } }, "Testdaten zurücksetzen"),
        h("button", { class: "link", onclick: () => { toggleTheme(); render(); } }, theme() === "dark" ? "Hell anzeigen" : "Dunkel anzeigen"),
        // Prüft, ob die Höhenschätzung im Hintergrund eingerichtet ist (kostet nichts)
        h("button", { class: "link", id: "ki-probe", onclick: async () => {
          H.probe = "Wird geprüft …"; render();
          const r = await store.hoeheSchaetzen({ probe: true });
          H.probe = r.ok ? (r.schluessel ? "Höhenschätzung bereit (" + r.modell + ")." : "Funktion erreichbar, aber in Supabase ist noch kein KI-Schlüssel hinterlegt.") : r.text + (r.hilfe ? " " + r.hilfe : "");
          if (H.step === "verbindung") render();
        } }, "Höhenschätzung prüfen"),
        H.probe ? h("p", { class: "note", role: "status", text: H.probe }) : null)
    ], h("button", { class: "btn primary block", onclick: () => {
      const url = document.getElementById("cfg-url").value.trim(), key = document.getElementById("cfg-key").value.trim();
      if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) || key.length < 20) { H.err = "Bitte eine Projekt-URL wie https://abcd.supabase.co und den Schlüssel eintragen."; return render(); }
      setConfig({ url: url.replace(/\/$/, ""), key }); location.reload();
    } }, "Speichern und verbinden"));
  }
  if (st === "palette") return screen("Palette", () => go("aufgaben"), [camView("palette"), err, manualEntry("m-pal", onPallet)]);
  if (!p) { H.step = "aufgaben"; return view(); }
  if (st === "hoehe") {
    const F = H.foto || (H.foto = { phase: "ohne", bild: null, klein: null, est: null, hinweis: "" });
    const zurueck = () => { stopCam(); H.foto = null; go("palette"); };
    // 1. Livebild: Foto aufnehmen
    if (F.phase === "kamera") return screen("Höhe", zurueck, [
      h("p", { class: "muted", text: p.id }), fotoCam(), err
    ], [h("button", { class: "btn primary block", id: "foto-los", onclick: fotoAufnehmen }, "Foto aufnehmen"),
        h("button", { class: "link", id: "foto-ohne", onclick: () => { stopCam(); F.phase = "ohne"; render(); } }, "Ohne Foto weiter")]);
    // 2. Foto ist unterwegs zur Schätzung
    if (F.phase === "sende") return screen("Höhe", zurueck, [
      h("p", { class: "muted", text: p.id }),
      h("img", { class: "foto-bild", src: F.bild, alt: "Aufgenommenes Foto der Palette" }),
      h("p", { class: "note", role: "status", text: "Höhe wird geschätzt …" })
    ], [h("button", { class: "btn primary block", disabled: true }, "Stimmt"),
        h("button", { class: "link", onclick: () => { F.abbruch = true; F.phase = "fertig"; F.hinweis = "Ohne Schätzung weiter."; render(); } }, "Nicht warten")]);
    // 3. Ergebnis (geschätzt) oder ohne Schätzung (dann die erwartete Höhe vom Lieferschein)
    const e = F.est, erwartet = p.hoehe_erwartet;
    const wert = e ? e.hoehe : (p.hoehe != null ? p.hoehe : erwartet);
    return screen("Höhe", zurueck, [
      h("p", { class: "muted", text: p.id }),
      F.bild ? h("img", { class: "foto-bild", src: F.bild, alt: "Aufgenommenes Foto der Palette" }) : null,
      H.edit ? h("div", { class: "row" }, h("input", { type: "text", id: "hoehe-in", class: "field", inputmode: "decimal", value: wert != null ? String(wert).replace(".", ",") : "" }), h("span", { class: "muted", text: "m" }))
             : h("div", { class: "big", text: "≈ " + fmtM(wert) }),
      e ? [h("p", { class: "note", text: e.grund }),
           e.sicher === "niedrig" || !e.palette ? h("p", { class: "err", text: "Unsichere Schätzung: bitte prüfen." }) : null,
           erwartet != null && Math.abs(e.hoehe - erwartet) > 0.15 ? h("p", { class: "note", text: "Lieferschein: " + fmtM(erwartet) }) : null]
        : [F.hinweis ? h("p", { class: "note", text: F.hinweis }) : null, h("p", { class: "note", text: "Höhe laut Lieferschein." })],
      h("div", { class: "row links" },
        H.edit ? null : h("button", { class: "link", onclick: () => { H.edit = true; render(); } }, "Korrigieren"),
        kameraMoeglich() ? h("button", { class: "link", id: "foto-neu", onclick: fotoNeu }, F.bild ? "Neu aufnehmen" : "Foto aufnehmen") : null,
        fotoDatei("Foto aus Datei")),
      err
    ], h("button", { class: "btn primary block", onclick: () => confirmHeight(H.edit ? parseM(document.getElementById("hoehe-in").value) : wert) }, "Stimmt"));
  }
  if (st === "gehe") {
    const s = S.slots[p.geplant];
    if (!s) return screen("Gehe zu", null, [h("p", { class: "err", text: "Für " + p.id + " ist kein Platz geplant." })], h("button", { class: "btn block", onclick: () => go("aufgaben") }, "Zu den Aufgaben"));
    return screen(H.note ? "Neuer Platz" : "Gehe zu", null, [
      h("div", { class: "target" }, h("div", { class: "big", text: s.code }), markSvg(s.pos, s.ebene, { cls: "mark big-mark" })),
      H.note ? h("p", { class: "note", text: H.note }) : null,
      rackMap(s.gang, { [s.code]: { kind: "target" } }), err
    ], h("button", { class: "btn primary block", onclick: () => go("platz") }, "Platz scannen"));
  }
  if (st === "platz") {
    const s = S.slots[p.geplant];
    return screen("Platz", () => go("gehe"), [
      camView("platz", s), err,
      h("button", { class: "btn block", id: "ohne", hidden: true, onclick: () => storeAt(p, s, "Code ohne Zeichen") }, "Ohne Zeichen bestätigen"),
      manualEntry("m-platz", v => { const x = slotByCode(v); if (x && x.code === s.code) storeAt(p, s, "eingetippt"); else { H.err = x ? "Falscher Platz: " + x.code + ". Gesucht: " + s.code + "." : "„" + v + "“ ist kein bekannter Platz."; log("platz_falsch", p.id, x ? x.code : v, "eingetippt, geplant " + s.code); commit(); render(); } }),
      h("button", { class: "link warn", onclick: startBelegt }, "Platz ist belegt")
    ]);
  }
  if (st === "leer") {
    const B = S.slots[H.b];
    const marks = {}; if (B) marks[B.code] = { kind: "here", label: "!" };
    H.cands.forEach((c, i) => { marks[c.code] = { kind: "cand", label: String(i + 1) }; });
    return screen("Platz belegt", () => go("platz"), [
      h("p", { class: "q", text: "Welcher Platz ist leer?" }),
      B ? rackMap(B.gang, marks) : null,
      H.cands.length ? h("div", { class: "cands" }, H.cands.map((c, i) => { const cs = S.slots[c.code];
        return h("button", { class: "cand-row", onclick: () => pickEmpty(c) }, h("span", { class: "cand-n", text: String(i + 1) }), h("span", { class: "cand-c", text: c.code }), cs ? markSvg(cs.pos, cs.ebene, { cls: "mark small-mark" }) : null); }))
        : h("p", { class: "muted", text: "Keine kürzlich eingelagerten Paletten in der Nähe." }),
      h("button", { class: "link", onclick: noneEmpty }, "Keiner ist leer"), err
    ]);
  }
  if (st === "fertig") {
    return screen("Eingelagert", null, [h("div", { class: "done", text: "✓" }), h("div", { class: "big", text: p.gescannt || "" }), h("p", { class: "muted", text: p.id })],
      h("button", { class: "btn primary block", onclick: weiter }, "Weiter"));
  }
  return screen("Aufgaben", null, h("p", { class: "muted", text: "Keine Aufgabe" }));
}
function render() {
  const v = view();
  if (H.banner) { const b = h("p", { class: "banner", text: H.banner }); v.querySelector(".body")?.prepend(b); }
  app.replaceChildren(v);
}
window.addEventListener("pagehide", stopCam);
document.addEventListener("visibilitychange", () => { if (document.hidden) stopCam(); else if (H.step === "palette" || H.step === "platz") render(); });
render();
