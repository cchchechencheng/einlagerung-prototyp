// Regal in 3D: zweite Ansicht neben der Vorderansicht. Gleiche Daten, gleiche Farben, gleiche Auswahl.
// Unter jedem Fach hängt am Träger das Zeichen des Platzcodes, in der Fassung aus mark.js
// (alt: Farbe = Ebene, Form = Fach; neu: Farbe und Form = Ebene, Fach als Zahl).
// Für Ebene 1 liegt das Zeichen vor dem Fach am Boden.
// three.js wird erst beim ersten Öffnen geladen. Die Bühne bleibt erhalten, wenn die Seite neu gezeichnet wird.
import { NEU, FORM_EBENE, SCHRIFT, formVon, imZeichen, schriftGroesse } from "./mark.js";

const FELD_B = 2.7, TIEFE = 1.1, TRAEGER = 0.12, PFOSTEN = 0.1, LAST_B = 0.8, LAST_T = 1.0;
const FLAECHE = { occ: "--occ", "u-A": "--uA", "u-B": "--uB", "u-C": "--uC", "h-krit": "--hk", "h-bald": "--hb", "h-ok": "--ho", "h-none": "--soft" };
const BLICK = { az: -0.52, el: 0.36 }; // von vorn links oben: Feld 01 liegt vorn
const SICHT = 12;                       // Höhe des Bildausschnitts in Metern bei Zoom 1

let B = null, laden = null, daten = null;

export function regal3d(d) {
  daten = d;
  if (!B) B = buehne();
  queueMicrotask(zeichnen); // erst wenn die Bühne im Dokument hängt
  return B.host;
}

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }

function buehne() {
  const host = el("div", "regal3d");
  const canvas = el("canvas");
  canvas.setAttribute("role", "img");
  const marken = el("div", "r3-marken"); marken.setAttribute("aria-hidden", "true");
  const tipp = el("div", "r3-tipp"); tipp.hidden = true;
  const meldung = el("p", "r3-meldung muted", "3D-Ansicht wird geladen …");
  const zurueck = el("button", "link r3-zurueck", "Ansicht zurücksetzen"); zurueck.type = "button"; zurueck.hidden = true;
  const hinweis = el("p", "r3-hinweis", "Ziehen dreht, das Mausrad zoomt, Umschalt und Ziehen verschiebt.");
  host.append(canvas, marken, hinweis, tipp, meldung, zurueck);
  return { host, canvas, marken, tipp, meldung, zurueck, bereit: false, bewegt: false, linien: [], faecher: [], schilder: [] };
}

function bibliothek() {
  if (!laden) laden = Promise.all([
    import("three"),
    import("three/addons/controls/OrbitControls.js"),
    import("three/addons/lines/LineSegments2.js"),
    import("three/addons/lines/LineSegmentsGeometry.js"),
    import("three/addons/lines/LineMaterial.js"),
  ]).then(([T, a, b, c, d]) => ({ T, OrbitControls: a.OrbitControls, LineSegments2: b.LineSegments2, LineSegmentsGeometry: c.LineSegmentsGeometry, LineMaterial: d.LineMaterial }));
  return laden;
}

async function zeichnen() {
  if (!B.host.isConnected) return;
  const zeigen = text => { B.meldung.textContent = text; B.meldung.hidden = false; };
  let L;
  try { L = await bibliothek(); }
  catch (e) { laden = null; return zeigen("Die 3D-Ansicht konnte nicht geladen werden. Die Vorderansicht zeigt dieselben Daten."); }
  if (!B.host.isConnected) return;
  if (!B.bereit) {
    try { einrichten(L); }
    catch (e) { return zeigen("Dieser Browser kann die 3D-Ansicht nicht darstellen. Die Vorderansicht zeigt dieselben Daten."); }
  }
  B.meldung.hidden = true;
  bauen();
  groesse();
  B.malen();
}

// ---------- Farben aus den CSS-Variablen (folgen Hell und Dunkel) ----------
function farbleser() {
  const cs = getComputedStyle(document.documentElement);
  const ctx = farbleser.ctx || (farbleser.ctx = document.createElement("canvas").getContext("2d"));
  return name => { ctx.fillStyle = "#000000"; ctx.fillStyle = cs.getPropertyValue(name).trim() || "#000000"; const x = ctx.fillStyle; return [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16) / 255); };
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const hex = a => "#" + a.map(v => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
const hell = a => 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];

function einrichten(L) {
  const { T, OrbitControls } = L;
  const renderer = new T.WebGLRenderer({ canvas: B.canvas, antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0); // Hintergrund kommt aus dem CSS
  const szene = new T.Scene();
  const kamera = new T.OrthographicCamera(-SICHT, SICHT, SICHT / 2, -SICHT / 2, 0.1, 400);
  const steuer = new OrbitControls(kamera, B.canvas);
  steuer.enableDamping = false; steuer.rotateSpeed = 0.4; steuer.zoomToCursor = true;
  steuer.minPolarAngle = 0.2; steuer.maxPolarAngle = Math.PI / 2 - 0.04;
  steuer.minAzimuthAngle = -1.35; steuer.maxAzimuthAngle = 1.35;
  Object.assign(B, { L, renderer, szene, kamera, steuer, strahl: new T.Raycaster(), zeiger: new T.Vector2(), tmp: new T.Vector3(), gruppe: null, schwebe: null, w: 0, h: 0, raf: 0 });

  B.malen = () => {
    if (B.raf) return;
    B.raf = requestAnimationFrame(() => {
      B.raf = 0; if (!B.host.isConnected) return;
      const s = blickSeiten();
      if (!B.seiten || s.join() !== B.seiten.join()) { B.seiten = s; rahmenSetzen(); }
      renderer.render(szene, kamera); schilderSetzen();
    });
  };
  // "bewegt" erst, wenn sich der Blick wirklich ändert (ein Klick auf ein Fach zählt nicht)
  let aktiv = false;
  steuer.addEventListener("start", () => { aktiv = true; B.tipp.hidden = true; });
  steuer.addEventListener("end", () => { aktiv = false; });
  steuer.addEventListener("change", () => { if (aktiv && !B.bewegt) { B.bewegt = true; B.zurueck.hidden = false; } B.malen(); });
  new ResizeObserver(() => { if (groesse()) B.malen(); }).observe(B.host);
  B.zurueck.addEventListener("click", () => { B.bewegt = false; B.zurueck.hidden = true; passend(); B.malen(); });

  // Zeigen und Anklicken: Fach unter dem Zeiger suchen (Strahl gegen die Fach-Quader)
  let unten = null;
  const treffer = ev => {
    const r = B.canvas.getBoundingClientRect();
    B.zeiger.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    B.strahl.setFromCamera(B.zeiger, kamera);
    let best = null, dist = Infinity;
    for (const f of B.faecher) {
      const p = B.strahl.ray.intersectBox(f.box, B.tmp);
      if (p) { const d = p.distanceToSquared(B.strahl.ray.origin); if (d < dist) { dist = d; best = f; } }
    }
    return best;
  };
  B.canvas.addEventListener("pointerdown", ev => { unten = { x: ev.clientX, y: ev.clientY }; });
  B.canvas.addEventListener("pointermove", ev => {
    if (ev.buttons) { schweben(null); return; }
    const f = treffer(ev); schweben(f);
    if (f) {
      const r = B.host.getBoundingClientRect();
      B.tipp.textContent = f.label; B.tipp.hidden = false;
      const x = Math.min(ev.clientX - r.left + 14, r.width - B.tipp.offsetWidth - 8), y = Math.min(ev.clientY - r.top + 16, r.height - B.tipp.offsetHeight - 8);
      B.tipp.style.transform = "translate(" + Math.max(8, x) + "px," + Math.max(8, y) + "px)";
    }
  });
  B.canvas.addEventListener("pointerleave", () => schweben(null));
  B.canvas.addEventListener("pointerup", ev => {
    const d = unten; unten = null;
    if (!d || ev.button !== 0 || Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 5) return;
    const f = treffer(ev);
    if (f) { if (daten && daten.onPick) daten.onPick(f.code); }
    else if (daten && daten.onLeer) daten.onLeer(); // Klick ins Leere: Auswahl aufheben
  });
  B.bereit = true;
}

// ---------- Geometrie ----------
function kanten(arr, x0, y0, z0, w, h, d) {
  const x1 = x0 + w, y1 = y0 + h, z1 = z0 + d;
  arr.push(x0, y0, z0, x1, y0, z0, x1, y0, z0, x1, y0, z1, x1, y0, z1, x0, y0, z1, x0, y0, z1, x0, y0, z0,
    x0, y1, z0, x1, y1, z0, x1, y1, z0, x1, y1, z1, x1, y1, z1, x0, y1, z1, x0, y1, z1, x0, y1, z0,
    x0, y0, z0, x0, y1, z0, x1, y0, z0, x1, y1, z0, x1, y0, z1, x1, y1, z1, x0, y0, z1, x0, y1, z1);
}

// Nur die sichtbaren Kanten eines Quaders: Der Quader gilt als geschlossen, die drei Kanten an der
// abgewandten Ecke entfallen. s = [x, y, z]: je Achse die Seite (0 = kleine, 1 = große), die zur Kamera zeigt.
// vorn: die vier Kanten der Fläche zum Gang hin. rest: die Kanten, die in die Tiefe laufen.
// ohneDeckel: Liegt ein Träger über dem Fach, verdeckt er die oberen und hinteren Kanten bis auf Stummel; dann
// entfallen sie, und in die Tiefe läuft nur die untere Kante auf der Seite zur Kamera.
function sichtKanten(vorn, rest, s, x0, y0, z0, w, h, d, ohneDeckel) {
  const X = [x0, x0 + w], Y = [y0, y0 + h], Z = [z0, z0 + d];
  for (const a of [0, 1]) for (const b of [0, 1]) {
    if (b === s[2]) vorn.push(X[0], Y[a], Z[b], X[1], Y[a], Z[b], X[a], Y[0], Z[b], X[a], Y[1], Z[b]);
    else {
      if (a === s[1] && !ohneDeckel) rest.push(X[0], Y[a], Z[b], X[1], Y[a], Z[b]);
      if (a === s[0] && !ohneDeckel) rest.push(X[a], Y[0], Z[b], X[a], Y[1], Z[b]);
    }
    if (b === s[1] ? !ohneDeckel : a === s[0]) rest.push(X[a], Y[b], Z[0], X[a], Y[b], Z[1]);
  }
}
// Rahmen um ein Fach: Die vordere Fläche liegt eine Spur vor dem Gestell, damit Träger und Pfosten sie nicht anschneiden.
const VOR = 0.006;
const SCHEIBE = 0.65; // Deckkraft der farbigen Fläche vor dem gewählten Fach
const SCHWEBE = 0.3; // dieselbe Fläche unter dem Zeiger, blasser
const fachRahmen = q => [q[0], q[1], q[2], q[3], q[4], q[5] + VOR];

// Welche Seiten zeigen zur Kamera? Ändert sich nur, wenn der Blick über die Mitte dreht.
function blickSeiten() {
  const v = B.kamera.getWorldDirection(B.tmp);
  return [v.x < 0 ? 1 : 0, v.y < 0 ? 1 : 0, v.z < 0 ? 1 : 0];
}

// Rahmen für "gewählt", "prüfen" und mögliche Fächer: liegen im Raum (was davor steht, verdeckt sie) und werden mit dem Blick neu gesetzt.
// Am Fach ist die vordere Öffnung kräftig, die Kanten in die Tiefe sind dünn. Um eine Palette ist alles kräftig.
function rahmenSetzen() {
  for (const o of B.rahmenObj || []) { B.gruppe.remove(o); o.geometry.dispose(); B.linien = B.linien.filter(m => m !== o.material); o.material.dispose(); }
  B.rahmenObj = [];
  if (!B.rahmen) return;
  for (const art of ["kand", "chk"]) {
    const dick = [], duenn = [];
    for (const r of B.rahmen[art]) r.fach ? sichtKanten(dick, duenn, B.seiten, ...fachRahmen(r.q), r.traeger) : sichtKanten(dick, dick, B.seiten, ...r.q);
    // Mögliche Fächer: alles dünn. Gewählt und Prüfen: Öffnung kräftig, Tiefe dünn.
    for (const [pos, breite] of art === "kand" ? [[duenn, 1], [dick, 1]] : [[duenn, 1.5], [dick, 3]]) { const o = B.linie(pos, { color: B.rahmen.farbe[art], linewidth: breite }); if (o) B.rahmenObj.push(o); }
  }
}

function bauen() {
  const { T, LineSegments2, LineSegmentsGeometry, LineMaterial } = B.L, d = daten;
  const rgb = farbleser();
  const lin = a => new T.Color().setRGB(a[0], a[1], a[2], T.SRGBColorSpace);
  const fg = rgb("--fg"), weiss = [1, 1, 1], schwarz = [0, 0, 0];

  if (B.gruppe) {
    B.szene.remove(B.gruppe);
    B.gruppe.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
  }
  const G = B.gruppe = new T.Group(); B.szene.add(G);
  B.linien = []; B.schwebe = null; B.schwebeCode = null;

  // Maße aus den Daten
  const ebenen = [...new Set(d.faecher.map(f => f.ebene))].sort((a, b) => a - b);
  const felder = [...new Set(d.faecher.map(f => f.feld))].sort((a, b) => a - b);
  const hmax = Object.fromEntries(d.faecher.map(f => [f.ebene, f.hmax]));
  const basis = {}; let y = 0;
  for (const e of ebenen) { basis[e] = y; y += hmax[e] + TRAEGER; }
  const oben = y - TRAEGER + 0.15, lang = felder.length * FELD_B, vorn = TIEFE / 2;
  const teilung = (FELD_B - PFOSTEN) / 3;
  const fx = f => felder.indexOf(f) * FELD_B;
  const mitteX = f => fx(f.feld) + PFOSTEN / 2 + teilung * (f.pos - 0.5);
  Object.assign(B, { lang, oben });

  // Flächen: ein Netz mit Farben je Ecke. Oben heller, vorn Grundton, Seiten dunkler.
  const voll = { pos: [], col: [] }, glas = { pos: [], col: [] }, moeglich = { pos: [], col: [] };
  const quader = (S, x0, y0, z0, w, h, t, farbe) => {
    const x1 = x0 + w, y1 = y0 + h, z1 = z0 + t;
    const o = lin(mix(farbe, weiss, 0.22)), v = lin(farbe), s = lin(mix(farbe, schwarz, 0.12));
    const F = [
      [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], o],
      [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], s],
      [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], v],
      [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], s],
      [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], s],
      [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], s],
    ];
    for (const [a, b, c, e, f] of F) for (const p of [a, b, c, a, c, e]) { S.pos.push(p[0], p[1], p[2]); S.col.push(f.r, f.g, f.b); }
  };
  const duenn = { pos: [], col: [] };
  const rand = (x0, y0, z0, w, h, t, farbe) => { const n = duenn.pos.length; kanten(duenn.pos, x0, y0, z0, w, h, t); const c = lin(farbe); for (let i = n; i < duenn.pos.length; i += 3) duenn.col.push(c.r, c.g, c.b); };

  // Boden
  const boden = rgb("--soft");
  quader(voll, -0.9, -0.03, -vorn - 0.4, lang + 1.8, 0.03, TIEFE + 2.0, boden);

  // Gestell: Pfosten, Querstreben, Träger
  const stahl = mix(rgb("--cand"), fg, 0.1);
  for (let i = 0; i <= felder.length; i++) {
    const x = i * FELD_B - PFOSTEN / 2;
    quader(voll, x, 0, vorn - 0.08, PFOSTEN, oben, 0.08, stahl);
    quader(voll, x, 0, -vorn, PFOSTEN, oben, 0.08, stahl);
    for (const e of ebenen.slice(1)) quader(voll, x + 0.03, basis[e] - TRAEGER + 0.03, -vorn + 0.08, PFOSTEN - 0.06, 0.05, TIEFE - 0.16, stahl);
  }
  for (let i = 0; i < felder.length; i++) for (const e of ebenen.slice(1)) {
    quader(voll, i * FELD_B + PFOSTEN / 2, basis[e] - TRAEGER, vorn - 0.05, FELD_B - PFOSTEN, TRAEGER, 0.05, stahl);
    quader(voll, i * FELD_B + PFOSTEN / 2, basis[e] - TRAEGER, -vorn, FELD_B - PFOSTEN, TRAEGER, 0.05, stahl);
  }

  // Paletten mit Ware: Höhe wie gemessen, Farbe wie in der Vorderansicht
  const dick = { res: [] }, panel = rgb("--panel");
  const rahmen = B.rahmen = { chk: [], kand: [] }, scheibe = { pos: [], col: [] };
  const wahl = lin(rgb("--wahl"));
  B.rahmenObj = []; B.seiten = null; // die alten Linien hingen an der alten Gruppe und sind mit ihr entsorgt
  B.faecher = [];
  for (const f of d.faecher) {
    const cx = mitteX(f), y0 = basis[f.ebene];
    const traeger = f.ebene !== ebenen[ebenen.length - 1]; // über allen Ebenen außer der obersten liegt ein Träger
    B.faecher.push({ code: f.code, label: f.label, traeger, box: new T.Box3(new T.Vector3(cx - teilung / 2, y0, -vorn), new T.Vector3(cx + teilung / 2, y0 + f.hmax, vorn)), fach: [cx - teilung / 2, y0, -vorn, teilung, f.hmax, TIEFE] });
    const klasse = (f.cls || "").split(" ").find(c => FLAECHE[c]);
    const h = f.hoehe != null ? Math.max(0.2, Math.min(f.hoehe, f.hmax - 0.03)) : null;
    const last = h != null ? [cx - LAST_B / 2, y0, -LAST_T / 2, LAST_B, h, LAST_T] : null;
    if (last && f.res) {
      quader(glas, ...last, rgb(klasse ? FLAECHE[klasse] : "--occ"));
      kanten(dick.res, ...last);
    } else if (last && (klasse || f.belegt)) {
      // Beim Platzwählen treten alle Paletten zurück, damit die möglichen Fächer auffallen
      const farbe = f.aus ? mix(rgb(FLAECHE[klasse] || "--occ"), panel, 0.6) : rgb(FLAECHE[klasse] || "--occ");
      quader(voll, ...last, farbe);
      rand(...last, mix(farbe, fg, f.aus ? 0.18 : 0.42));
    }
    if (f.kand) { const fach = B.faecher[B.faecher.length - 1].fach; quader(moeglich, ...fach, rgb("--muted")); rahmen.kand.push({ q: fach, fach: true, traeger }); }
    if (f.chk) rahmen.chk.push(last ? { q: last } : { q: B.faecher[B.faecher.length - 1].fach, fach: true, traeger });
    // Gewählt: die ganze Öffnung zum Gang als halb durchsichtige farbige Fläche, kein Rahmen
    if (f.sel) {
      const [x0, yy, z0, w, hh, t] = B.faecher[B.faecher.length - 1].fach, z = z0 + t + VOR;
      for (const p of [[x0, yy], [x0 + w, yy], [x0 + w, yy + hh], [x0, yy], [x0 + w, yy + hh], [x0, yy + hh]]) { scheibe.pos.push(p[0], p[1], z); scheibe.col.push(wahl.r, wahl.g, wahl.b); }
    }
  }

  const netz = (S, material) => {
    if (!S.pos.length) return;
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(S.pos, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(S.col, 3));
    G.add(new T.Mesh(g, material));
  };
  netz(voll, new T.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  netz(glas, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.38, depthWrite: false }));
  netz(moeglich, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.16, depthWrite: false }));
  netz(scheibe, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: SCHEIBE, depthWrite: false }));

  const linie = (pos, opt, col) => {
    if (!pos.length) return null;
    const g = new LineSegmentsGeometry(); g.setPositions(pos); if (col) g.setColors(col);
    const m = new LineMaterial({ linewidth: 1, ...opt }); m.resolution.set(B.w || 1, B.h || 1);
    B.linien.push(m);
    const o = new LineSegments2(g, m); if (opt.depthTest === false) o.renderOrder = 5; G.add(o); return o;
  };
  B.linie = linie;
  linie(duenn.pos, { vertexColors: true, linewidth: 1 }, duenn.col);
  linie(dick.res, { color: lin(fg), linewidth: 2 });
  rahmen.farbe = { chk: lin(rgb("--warn")), kand: lin(rgb("--muted")) };
  // Unter dem Zeiger: dieselbe Fläche wie bei der Auswahl, nur blasser
  B.scheibeSchwebe = q => {
    const [x0, yy, z0, w, hh, t] = q, z = z0 + t + VOR, pos = [];
    for (const p of [[x0, yy], [x0 + w, yy], [x0 + w, yy + hh], [x0, yy], [x0 + w, yy + hh], [x0, yy + hh]]) pos.push(p[0], p[1], z);
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    const o = new T.Mesh(g, new T.MeshBasicMaterial({ color: wahl, transparent: true, opacity: SCHWEBE, depthWrite: false })); G.add(o); return o;
  };

  // Zeichen: ein Bild mit allen 12 Zeichen (4 Ebenen × 3 Fächer), jedes Fach zeigt seinen Ausschnitt
  const K = 128, bild = document.createElement("canvas"); bild.width = K * 4; bild.height = K * 3;
  const c2 = bild.getContext("2d");
  ebenen.forEach((e, spalte) => {
    const farbe = rgb("--l" + e);
    for (let fach = 1; fach <= 3; fach++) {
      const x = spalte * K, yy = (fach - 1) * K, r = K * 0.44, mx = x + K / 2, my = yy + K / 2;
      const form = formVon(fach, e), text = imZeichen(fach, e);
      c2.fillStyle = hex(farbe); c2.beginPath();
      if (form === "dreieck") { c2.moveTo(mx, my - r); c2.lineTo(mx + r, my + r * 0.86); c2.lineTo(mx - r, my + r * 0.86); c2.closePath(); }
      else if (form === "kreis") c2.arc(mx, my, r * 0.94, 0, Math.PI * 2);
      else if (form === "raute") { c2.moveTo(mx, my - r); c2.lineTo(mx + r, my); c2.lineTo(mx, my + r); c2.lineTo(mx - r, my); c2.closePath(); }
      else c2.rect(mx - r * 0.84, my - r * 0.84, r * 1.68, r * 1.68);
      c2.fill();
      c2.fillStyle = hell(farbe) > 0.3 ? "#111111" : "#ffffff";
      c2.font = "700 " + Math.round(K * schriftGroesse(text) / 100) + "px " + SCHRIFT; c2.textAlign = "center"; c2.textBaseline = "middle";
      c2.fillText(text, mx, my + (form === "dreieck" ? r * 0.3 : 0.04 * K));
    }
  });
  const tex = new T.CanvasTexture(bild); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
  const Z = { pos: [], uv: [] };
  for (const f of d.faecher) {
    const cx = mitteX(f), spalte = ebenen.indexOf(f.ebene), u0 = spalte / 4, u1 = (spalte + 1) / 4, v1 = 1 - (f.pos - 1) / 3, v0 = 1 - f.pos / 3;
    let P;
    if (f.ebene === ebenen[0]) { const a = 0.28, z = vorn + 0.46; P = [[cx - a, 0.005, z + a], [cx + a, 0.005, z + a], [cx + a, 0.005, z - a], [cx - a, 0.005, z - a]]; }
    else { const a = 0.2, my = basis[f.ebene] - TRAEGER / 2, z = vorn + 0.012; P = [[cx - a, my - a, z], [cx + a, my - a, z], [cx + a, my + a, z], [cx - a, my + a, z]]; }
    const UV = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (const i of [0, 1, 2, 0, 2, 3]) { Z.pos.push(...P[i]); Z.uv.push(...UV[i]); }
  }
  const zg = new T.BufferGeometry();
  zg.setAttribute("position", new T.Float32BufferAttribute(Z.pos, 3));
  zg.setAttribute("uv", new T.Float32BufferAttribute(Z.uv, 2));
  const zeichen = new T.Mesh(zg, new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })); zeichen.renderOrder = 2; G.add(zeichen);

  // Beschriftung als HTML über dem Bild (scharf, folgt Hell und Dunkel)
  B.schilder = [];
  const schild = (knoten, x, yy, z, anker, feld) => { B.schilder.push({ el: knoten, p: new T.Vector3(x, yy, z), anker, feld }); return knoten; };
  const gew = d.faecher.find(f => f.sel);
  B.marken.replaceChildren(
    ...felder.map(f => schild(el("span", "r3-feld" + (gew && gew.feld === f ? " on" : ""), "Feld " + String(f).padStart(2, "0")), fx(f) + FELD_B / 2, 0, vorn + 1.05, "translate(-50%, 2px)", true)),
    ...ebenen.map(e => { const s = el("span", "r3-ebene" + (gew && gew.ebene === e ? " on" : "")); const i = el("i"); i.style.background = "var(--l" + e + ")"; if (NEU) i.className = "f-" + FORM_EBENE[e]; s.append(i, "Ebene " + e); return schild(s, -0.75, basis[e] + hmax[e] / 2, 0, "translate(-100%, -50%)"); }));

  B.canvas.setAttribute("aria-label", "Regal Gang " + d.gang + " in 3D, " + d.faecher.filter(f => f.belegt).length + " von " + d.faecher.length + " Plätzen belegt. Einzelne Plätze stehen in der Vorderansicht.");
}

function schweben(f) {
  const code = f ? f.code : null;
  if (code === B.schwebeCode) { if (!f) B.tipp.hidden = true; return; }
  B.schwebeCode = code;
  if (B.schwebe) { B.gruppe.remove(B.schwebe); B.schwebe.geometry.dispose(); B.schwebe.material.dispose(); B.schwebe = null; }
  if (f) B.schwebe = B.scheibeSchwebe(f.fach);
  else B.tipp.hidden = true;
  B.canvas.style.cursor = f ? "pointer" : "";
  B.malen();
}

function schilderSetzen() {
  const v = B.tmp, feldX = [];
  for (const s of B.schilder) {
    v.copy(s.p).project(B.kamera);
    const x = (v.x + 1) / 2 * B.w;
    if (s.feld) feldX.push(x);
    s.el.style.transform = "translate(" + x.toFixed(1) + "px," + ((1 - v.y) / 2 * B.h).toFixed(1) + "px) " + s.anker;
  }
  // Wird es eng (schmales Fenster, weit herausgezoomt), nur jedes zweite oder dritte Feld beschriften
  const abstand = feldX.length > 1 ? Math.abs(feldX[1] - feldX[0]) : 999, schritt = Math.max(1, Math.ceil(52 / Math.max(1, abstand)));
  let n = 0;
  for (const s of B.schilder) if (s.feld) s.el.hidden = (n++ % schritt) !== 0;
}

function groesse() {
  const w = B.host.clientWidth, h = B.host.clientHeight;
  if (!w || !h || !B.bereit) return false;
  if (w === B.w && h === B.h) return false;
  B.w = w; B.h = h;
  B.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  B.renderer.setSize(w, h, false);
  const k = B.kamera, breite = SICHT * w / h;
  k.left = -breite / 2; k.right = breite / 2; k.top = SICHT / 2; k.bottom = -SICHT / 2;
  k.updateProjectionMatrix();
  for (const m of B.linien) m.resolution.set(w, h); // Linienbreite in CSS-Pixeln
  if (!B.bewegt) passend();
  return true;
}

// Standardblick: ganzes Regal im Bild. Der Rand für die Beschriftung ist in Pixeln fest (links die Ebenen).
const RAND = { links: 66, rechts: 12, oben: 10, unten: 16 };
function passend() {
  const { T } = B.L, k = B.kamera;
  if (!B.lang || !B.w) return;
  const mitte = new T.Vector3(B.lang / 2, B.oben / 2, 0), r = 120, ce = Math.cos(BLICK.el);
  k.zoom = 1; k.up.set(0, 1, 0);
  k.position.set(mitte.x + r * Math.sin(BLICK.az) * ce, mitte.y + r * Math.sin(BLICK.el), mitte.z + r * ce * Math.cos(BLICK.az));
  k.lookAt(mitte); k.updateMatrixWorld();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const x of [-0.9, B.lang + 0.9]) for (const y of [-0.03, B.oben]) for (const z of [-TIEFE / 2 - 0.4, TIEFE / 2 + 1.6]) {
    const v = new T.Vector3(x, y, z).applyMatrix4(k.matrixWorldInverse);
    x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
  }
  // Pixel je Meter so, dass Regal plus Rand ins Bild passt
  const s = Math.max(1, Math.min((B.w - RAND.links - RAND.rechts) / (x1 - x0), (B.h - RAND.oben - RAND.unten) / (y1 - y0)));
  const dx = (x0 + x1) / 2 - (RAND.links - RAND.rechts) / (2 * s), dy = (y0 + y1) / 2 - (RAND.unten - RAND.oben) / (2 * s);
  const schub = new T.Vector3().setFromMatrixColumn(k.matrixWorld, 0).multiplyScalar(dx)
    .add(new T.Vector3().setFromMatrixColumn(k.matrixWorld, 1).multiplyScalar(dy));
  mitte.add(schub); k.position.add(schub);
  B.steuer.target.copy(mitte);
  k.zoom = s * SICHT / B.h;
  B.steuer.minZoom = k.zoom * 0.7; B.steuer.maxZoom = k.zoom * 12;
  k.updateProjectionMatrix();
  B.steuer.update();
}
