import { open, getConfig, setConfig } from "./store.js";
import { downloadCsv } from "./export.js";

const app = document.getElementById("app");
const V = { filter: null, sel: null, selSlot: null, banner: "", connErr: "" };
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
const lvl = e => h("span", { class: "lvl" }, h("i", { style: "background:" + (COL[e] || "var(--line)") }), String(e));

function pills(p) {
  const out = [h("span", { class: "pill " + (p.status || ""), text: p.status === "problem" ? "Problem" : (p.status || "–") })];
  if (p.pruefen) out.push(" ", h("span", { class: "pill pruefen", text: "prüfen" }));
  return out;
}

function deskCell(s) {
  const selP = V.sel && S.pallets[V.sel];
  const isSel = (selP && (selP.geplant === s.code || selP.gescannt === s.code)) || V.selSlot === s.code;
  let cls = "cell", txt = "";
  if (s.belegt) { cls += " occ"; txt = s.belegt === "unbekannt" ? "?" : s.belegt; }
  else if (s.reserviert) { cls += " res"; txt = "→ " + s.reserviert; }
  if (s.pruefen) cls += " chk";
  if (isSel) cls += " sel";
  const title = s.code + (s.belegt ? ", belegt: " + s.belegt : s.reserviert ? ", reserviert für " + s.reserviert : ", frei") + ", Fach " + fmtM(s.hmax);
  return h("button", { class: cls, title, "aria-label": title, onclick: () => {
    if (s.belegt && s.belegt !== "unbekannt") { V.sel = s.belegt; V.selSlot = null; }
    else if (s.reserviert) { V.sel = s.reserviert; V.selSlot = null; }
    else { V.sel = null; V.selSlot = s.code; }
    render();
  } }, txt);
}
function rack(gang) {
  const ss = slots().filter(s => s.gang === gang);
  const felder = [...new Set(ss.map(s => s.feld))].sort((a, b) => a - b);
  const ebenen = [...new Set(ss.map(s => s.ebene))].sort((a, b) => b - a);
  const posn = [...new Set(ss.map(s => s.pos))].sort((a, b) => a - b);
  return h("div", { class: "rack desk" },
    h("div", { class: "rack-gang", text: "Gang " + gang }),
    ebenen.map(e => h("div", { class: "rack-row" },
      h("div", { class: "rack-lab on" }, h("i", { style: "background:" + COL[e] }), String(e)),
      felder.map(f => h("div", { class: "rack-feld" }, posn.map(pn => { const s = ss.find(x => x.feld === f && x.ebene === e && x.pos === pn); return s ? deskCell(s) : h("div", { class: "cell" }); }))))),
    h("div", { class: "rack-foot" }, h("span"), felder.map(f => h("span", { class: "on", text: String(f).padStart(2, "0") }))));
}

function detail() {
  if (V.selSlot) {
    const s = S.slots[V.selSlot]; if (!s) return h("div");
    const kids = [h("h2", { text: s.code }), h("dl", { class: "detail" },
      h("dt", { text: "Fachhöhe" }), h("dd", { text: fmtM(s.hmax) }),
      h("dt", { text: "Zeichen" }), h("dd", null, lvl(s.ebene), " ", SHAPE[s.pos] || ""),
      h("dt", { text: "Zustand" }), h("dd", { text: s.belegt === "unbekannt" ? "Belegt, Palette unbekannt" : s.belegt ? "Belegt: " + s.belegt : s.reserviert ? "Reserviert für " + s.reserviert : "Frei" }))];
    if (s.belegt === "unbekannt") kids.push(h("div", { class: "actions" },
      h("button", { class: "btn", onclick: () => { s.belegt = null; s.pruefen = false; log("geprueft", null, s.code, "ist leer"); store.commit(); render(); } }, "Geprüft: leer"),
      h("button", { class: "btn", onclick: () => { s.pruefen = false; log("geprueft", null, s.code, "bleibt belegt"); store.commit(); render(); } }, "Geprüft: belegt")));
    return h("section", { class: "pane" }, kids);
  }
  const p = V.sel && S.pallets[V.sel];
  if (!p) return h("section", { class: "pane" }, h("p", { class: "muted", text: "Palette in der Liste oder im Regal anklicken." }));
  const kids = [h("div", { class: "pane-head" }, h("h2", { text: p.id }), h("div", null, pills(p))),
    h("dl", { class: "detail" },
      h("dt", { text: "Artikel" }), h("dd", { text: p.artikel || "–" }),
      h("dt", { text: "Höhe" }), h("dd", { text: p.hoehe != null ? fmtM(p.hoehe) + ", am Handheld bestätigt" : fmtM(p.hoehe_erwartet) + ", erwartet" }),
      h("dt", { text: "Platz" }), h("dd", { text: p.gescannt ? p.gescannt + (p.pruefen ? ", vermutet" : ", gescannt") : p.geplant ? p.geplant + ", geplant" : "–" }),
      p.grund ? [h("dt", { text: "Warum" }), h("dd", { text: p.grund })] : null,
      p.hinweis ? [h("dt", { text: "Hinweis" }), h("dd", { text: p.hinweis })] : null)];
  if (p.pruefen) kids.push(h("div", { class: "actions" }, h("button", { class: "btn", onclick: () => {
    p.pruefen = false; p.hinweis = "";
    if (p.gescannt && S.slots[p.gescannt]) S.slots[p.gescannt].pruefen = false;
    log("geprueft", p.id, p.gescannt, "Platz bestätigt"); store.commit(); render();
  } }, "Geprüft")));
  return h("section", { class: "pane" }, kids);
}
function log(typ, palette, platz, ergebnis) { S.events.push({ ts: Date.now(), typ, palette, platz, ergebnis }); }

function connect() {
  const cfg = getConfig() || {};
  return h("section", { class: "pane connect" },
    h("h2", { text: "Mit dem Handheld verbinden" }),
    h("p", { class: "muted", text: "Ohne Verbindung zeigt diese Seite nur Daten dieses Rechners. Projekt-URL und anon key aus Supabase (Project Settings → API) eintragen. Sie bleiben nur auf diesem Gerät gespeichert." }),
    h("div", { class: "connect-row" },
      h("input", { type: "text", id: "cfg-url", class: "field", placeholder: "https://….supabase.co", value: cfg.url || "", autocomplete: "off", spellcheck: "false" }),
      h("input", { type: "password", id: "cfg-key", class: "field", placeholder: "anon key", value: cfg.key || "", autocomplete: "off" }),
      h("button", { class: "btn primary", onclick: () => {
        const url = document.getElementById("cfg-url").value.trim(), key = document.getElementById("cfg-key").value.trim();
        if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) || key.length < 20) { V.connErr = "Bitte eine Projekt-URL wie https://abcd.supabase.co und den anon key eintragen."; return render(); }
        setConfig({ url: url.replace(/\/$/, ""), key }); location.reload();
      } }, "Verbinden")),
    V.connErr ? h("p", { class: "err", text: V.connErr }) : null);
}

function view() {
  const sess = S.session;
  const handTxt = sess ? (STEP[sess.schritt] || sess.schritt || "–") + (sess.palette ? ", " + sess.palette : "") + (sess.ziel && (sess.schritt === "gehe" || sess.schritt === "platz") ? " → " + sess.ziel : "") : "noch nicht geöffnet";
  const liefs = [...new Set(pallets().map(p => p.lieferung).filter(Boolean))].sort();
  if (V.filter == null) V.filter = liefs.length ? liefs[liefs.length - 1] : "alle";
  let rows = pallets();
  if (V.filter !== "alle") rows = rows.filter(p => p.lieferung === V.filter);
  const order = { problem: 0, erfasst: 1, unterwegs: 2, erwartet: 3, eingelagert: 4 };
  rows.sort((a, b) => (b.pruefen ? 1 : 0) - (a.pruefen ? 1 : 0) || (order[a.status] ?? 9) - (order[b.status] ?? 9) || a.id.localeCompare(b.id));
  const gangs = [...new Set(slots().map(s => s.gang))].sort();
  const events = [...S.events].sort((a, b) => b.ts - a.ts).slice(0, 60);
  return h("div", { class: "desk" },
    h("header", { class: "topbar" },
      h("h1", { text: "Einlagerung" }),
      h("span", { class: "mode " + store.mode, text: store.mode === "geteilt" ? "verbunden" : "nur dieser Rechner" }),
      h("div", { class: "live" }, h("span", { class: "dot" + (store.mode === "geteilt" ? " on" : "") }), h("span", { class: "muted", text: "Handheld:" }), h("b", { text: handTxt }), sess && sess.ts ? h("span", { class: "faint", text: fmtT(sess.ts) }) : null)),
    V.banner ? h("p", { class: "banner", text: V.banner }) : null,
    store.mode === "lokal" ? connect() : null,
    h("div", { class: "grid2" },
      h("section", { class: "pane" },
        h("div", { class: "pane-head" }, h("h2", { text: "Paletten" }),
          h("div", { class: "filt" }, liefs.map(l => h("button", { "aria-pressed": String(V.filter === l), onclick: () => { V.filter = l; render(); } }, "Lieferung " + l)),
            h("button", { "aria-pressed": String(V.filter === "alle"), onclick: () => { V.filter = "alle"; render(); } }, "Alle"))),
        h("div", { class: "tablewrap" }, h("table", null,
          h("thead", null, h("tr", null, ["Palette", "Artikel", "Höhe", "Platz", "Status"].map(t => h("th", { text: t })))),
          h("tbody", null, rows.length ? rows.map(p => h("tr", { class: "row" + (V.sel === p.id ? " sel" : ""), onclick: () => { V.sel = p.id; V.selSlot = null; render(); } },
            h("td", { text: p.id }), h("td", { text: p.artikel || "" }),
            h("td", null, p.hoehe != null ? fmtM(p.hoehe) : h("span", { class: "faint", text: fmtM(p.hoehe_erwartet) })),
            h("td", { text: p.gescannt || p.geplant || "–" }), h("td", null, pills(p))))
            : h("tr", null, h("td", { colspan: "5", class: "muted", text: "Keine Paletten." })))))),
      h("div", { class: "stack" }, h("section", { class: "pane" }, h("h2", { text: "Regal" }), gangs.map(rack)), detail())),
    h("section", { class: "pane" },
      h("div", { class: "pane-head" }, h("h2", { text: "Protokoll" }), h("button", { class: "btn", onclick: () => downloadCsv(S.events) }, "Als CSV exportieren")),
      h("div", { class: "log" }, events.length ? events.map(e => h("div", null, h("time", { text: fmtT(e.ts) }), h("span", { text: [e.palette, e.platz, e.ergebnis].filter(Boolean).join("  ") }), h("span", { class: "faint", text: e.typ })))
        : h("p", { class: "muted", text: "Noch nichts passiert." }))));
}
function render() { app.replaceChildren(view()); }
render();
