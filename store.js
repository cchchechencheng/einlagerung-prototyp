// Speicher. Zwei Betriebsarten mit derselben Schnittstelle:
//   lokal   – nur dieses Gerät (localStorage)
//   geteilt – Supabase, alle Geräte live verbunden
// Projekt-URL und Schlüssel stehen NICHT im Code: sie werden auf jedem Gerät einmal eingegeben.
import { PLAETZE, PALETTEN, MHD, DATENSTAND } from "./daten.js";

const KEY = "einlagerung-v1";
const CFG = "einlagerung-verbindung";
const DEVICE = (() => { try { let d = localStorage.getItem("einlagerung-geraet"); if (!d) { d = Math.random().toString(36).slice(2, 8); localStorage.setItem("einlagerung-geraet", d); } return d; } catch (e) { return "x"; } })();

const SLOT_F = ["code", "gang", "feld", "ebene", "pos", "hmax", "barcode", "belegt", "reserviert", "pruefen"];
const PAL_F = ["id", "barcode", "artikel", "hoehe_erwartet", "hoehe", "status", "geplant", "gescannt", "lieferung", "ts", "pruefen", "hinweis", "grund"];
const pick = (o, f) => Object.fromEntries(f.map(k => [k, o[k] === undefined ? null : o[k]]));
const num = v => (v == null ? null : Number(v));
const normSlot = r => ({ ...pick(r, SLOT_F), feld: num(r.feld), ebene: num(r.ebene), pos: num(r.pos), hmax: num(r.hmax), pruefen: !!r.pruefen });
const normPal = r => ({ ...pick(r, PAL_F), hoehe_erwartet: num(r.hoehe_erwartet), hoehe: num(r.hoehe), ts: num(r.ts), pruefen: !!r.pruefen, hinweis: r.hinweis || "", grund: r.grund || "", mhd: MHD[r.id] || null });

export function fresh() {
  const now = Date.now();
  const slots = {};
  for (const p of PLAETZE) slots[p.code] = normSlot({ ...p, reserviert: null, pruefen: false });
  const pallets = {};
  for (const p of PALETTEN) {
    pallets[p.id] = normPal({
      ...p,
      hoehe: p.status === "eingelagert" ? p.hoehe_erwartet : null,
      geplant: p.gescannt || null,
      ts: p.alter_min != null ? now - p.alter_min * 60000 : null,
    });
  }
  return { slots, pallets, events: [], session: null };
}

export function getConfig() { try { return JSON.parse(localStorage.getItem(CFG)) || null; } catch (e) { return null; } }
export function setConfig(c) { try { if (c) localStorage.setItem(CFG, JSON.stringify(c)); else localStorage.removeItem(CFG); } catch (e) { /* egal */ } }

function replaceState(state, next) { state.slots = next.slots; state.pallets = next.pallets; state.events = next.events; state.session = next.session || null; }

/* ---------- lokal ---------- */
function openLocal() {
  const state = fresh();
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    // Nur übernehmen, wenn das gespeicherte Lager dasselbe Layout hat wie die aktuellen Testdaten.
    if (s && s.slots && s.pallets && Array.isArray(s.events) && s.datenstand === DATENSTAND) replaceState(state, s);
  } catch (e) { /* leer */ }
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...state, datenstand: DATENSTAND })); } catch (e) { /* privat */ } };
  persist();
  return {
    mode: "lokal", device: DEVICE, state,
    commit: persist,
    async reset() { replaceState(state, fresh()); persist(); },
    setSession(o) { state.session = { ...o, ts: Date.now() }; },
    close() {},
  };
}

/* ---------- geteilt (Supabase) ---------- */
async function openShared(cfg, onRemote, onError) {
  const sb = window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: false } });
  const state = { slots: {}, pallets: {}, events: [], session: null };
  const snap = new Map();
  let sentEvents = 0;

  // Die Web-API liefert höchstens 1000 Zeilen pro Abfrage: seitenweise holen.
  async function every(table, orderBy) {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const r = await sb.from(table).select("*").order(orderBy, { ascending: true }).range(from, from + 999);
      if (r.error) return { data: null, error: r.error };
      rows.push(...r.data);
      if (r.data.length < 1000) return { data: rows, error: null };
    }
  }
  async function loadAll() {
    const [pl, pa, ev, si] = await Promise.all([
      every("plaetze", "code"),
      every("paletten", "id"),
      every("ereignisse", "ts"),
      sb.from("sitzung").select("*").eq("id", "hand").maybeSingle(),
    ]);
    const err = pl.error || pa.error || ev.error || si.error;
    if (err) throw err;
    const slots = {}, pallets = {};
    pl.data.forEach(r => { slots[r.code] = normSlot(r); });
    pa.data.forEach(r => { pallets[r.id] = normPal(r); });
    replaceState(state, { slots, pallets, events: ev.data.map(e => ({ ts: num(e.ts), typ: e.typ, palette: e.palette, platz: e.platz, ergebnis: e.ergebnis, geraet: e.geraet })), session: si.data || null });
    snap.clear();
    for (const s of Object.values(slots)) snap.set("s:" + s.code, JSON.stringify(s));
    for (const p of Object.values(pallets)) snap.set("p:" + p.id, JSON.stringify(p));
    sentEvents = state.events.length;
  }
  await loadAll();

  const channel = sb.channel("einlagerung")
    .on("postgres_changes", { event: "*", schema: "public", table: "plaetze" }, ({ eventType, new: n, old: o }) => {
      if (eventType === "DELETE") { delete state.slots[o.code]; snap.delete("s:" + o.code); }
      else { const s = normSlot(n); state.slots[s.code] = s; snap.set("s:" + s.code, JSON.stringify(s)); }
      onRemote("plaetze");
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "paletten" }, ({ eventType, new: n, old: o }) => {
      if (eventType === "DELETE") { delete state.pallets[o.id]; snap.delete("p:" + o.id); }
      else { const p = normPal(n); state.pallets[p.id] = p; snap.set("p:" + p.id, JSON.stringify(p)); }
      onRemote("paletten");
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "ereignisse" }, ({ new: e }) => {
      if (e.geraet === DEVICE) return; // eigene sind schon da
      state.events.push({ ts: num(e.ts), typ: e.typ, palette: e.palette, platz: e.platz, ergebnis: e.ergebnis, geraet: e.geraet });
      sentEvents++;
      onRemote("ereignisse");
    })
    .on("postgres_changes", { event: "DELETE", schema: "public", table: "ereignisse" }, () => { resync(); })
    .on("postgres_changes", { event: "*", schema: "public", table: "sitzung" }, ({ new: n }) => { if (n && n.id === "hand") { state.session = n; onRemote("sitzung"); } })
    // Live-Updates greifen erst ein, zwei Sekunden nach dem Verbinden: danach einmal alles neu laden.
    .subscribe(status => { if (status === "SUBSCRIBED") setTimeout(resync, 2500); });

  // Alles neu laden (nach dem Verbinden, nach Zurücksetzen auf einem anderen Gerät, wenn das Handy wieder aufwacht).
  let resyncTimer = null;
  function resync() {
    clearTimeout(resyncTimer);
    resyncTimer = setTimeout(async () => {
      try { await queue; await loadAll(); onRemote("alle"); } catch (e) { onError(e); }
    }, 300);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) resync(); });

  let queue = Promise.resolve();
  async function flush() {
    const slots = [], pals = [];
    for (const s of Object.values(state.slots)) { const j = JSON.stringify(s); if (snap.get("s:" + s.code) !== j) { slots.push(pick(s, SLOT_F)); snap.set("s:" + s.code, j); } }
    for (const p of Object.values(state.pallets)) { const j = JSON.stringify(p); if (snap.get("p:" + p.id) !== j) { pals.push(pick(p, PAL_F)); snap.set("p:" + p.id, j); } }
    const evs = state.events.slice(sentEvents).map(e => ({ ts: e.ts, typ: e.typ, palette: e.palette, platz: e.platz, ergebnis: e.ergebnis, geraet: DEVICE }));
    sentEvents = state.events.length;
    const jobs = [];
    if (slots.length) jobs.push(sb.from("plaetze").upsert(slots));
    if (pals.length) jobs.push(sb.from("paletten").upsert(pals));
    if (evs.length) jobs.push(sb.from("ereignisse").insert(evs));
    const res = await Promise.all(jobs);
    const bad = res.find(r => r.error);
    if (bad) onError(bad.error);
  }

  async function chunked(table, rows) {
    for (let i = 0; i < rows.length; i += 500) {
      const r = await sb.from(table).upsert(rows.slice(i, i + 500));
      if (r.error) return r;
    }
    return null;
  }

  return {
    mode: "geteilt", device: DEVICE, state,
    commit() { queue = queue.then(flush).catch(e => onError(e)); return queue; },
    async reset() {
      await queue;
      const f = fresh();
      const r1 = await sb.from("ereignisse").delete().gte("id", 0);
      const r2 = await sb.from("paletten").delete().neq("id", "");
      const r3 = await chunked("plaetze", Object.values(f.slots).map(s => pick(s, SLOT_F)));
      const r4 = await chunked("paletten", Object.values(f.pallets).map(p => pick(p, PAL_F)));
      const r5 = await sb.from("sitzung").upsert({ id: "hand", schritt: "aufgaben", palette: null, ziel: null, hinweis: "", ts: Date.now() });
      const bad = [r1, r2, r3, r4, r5].find(r => r && r.error);
      if (bad) onError(bad.error);
      await loadAll();
    },
    setSession(o) { sb.from("sitzung").upsert({ id: "hand", schritt: o.schritt, palette: o.palette || null, ziel: o.ziel || null, hinweis: o.hinweis || "", ts: Date.now() }).then(r => { if (r.error) onError(r.error); }); },
    close() { try { sb.removeChannel(channel); } catch (e) { /* egal */ } },
  };
}

// onRemote(kind): ein anderes Gerät hat etwas geändert. onError(err): Speichern/Verbinden ging schief.
export async function open(onRemote = () => {}, onError = () => {}) {
  const cfg = getConfig();
  // Viele Änderungen auf einmal (z. B. Zurücksetzen auf einem anderen Gerät) nur einmal melden.
  let timer = null;
  const notify = kind => { clearTimeout(timer); timer = setTimeout(() => onRemote(kind), 150); };
  if (cfg && cfg.url && cfg.key) {
    if (!window.supabase) { onError(new Error("Supabase-Bibliothek nicht geladen")); return openLocal(); }
    try { return await openShared(cfg, notify, onError); }
    catch (e) { onError(e); }
  }
  return openLocal();
}
