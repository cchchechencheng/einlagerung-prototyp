// Speicher. Zwei Betriebsarten mit derselben Schnittstelle:
//   lokal   – nur dieses Gerät (localStorage)
//   geteilt – Supabase, alle Geräte live verbunden
// Projekt-URL und Schlüssel stehen NICHT im Code: sie werden auf jedem Gerät einmal eingegeben.
import { PLAETZE, PALETTEN, MHD, DATENSTAND } from "./daten.js";

const KEY = "einlagerung-v1";
const CFG = "einlagerung-verbindung";
const FOTO = "einlagerung-foto-";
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
    async reset() {
      replaceState(state, fresh()); persist();
      try { for (const k of Object.keys(localStorage)) if (k.startsWith(FOTO)) localStorage.removeItem(k); } catch (e) { /* egal */ }
    },
    setSession(o) { state.session = { ...o, ts: Date.now() }; },
    // Fotos der Höhenmessung: ohne Verbindung nur auf diesem Gerät, und ohne KI-Schätzung.
    async fotoSpeichern(palette, foto) { try { localStorage.setItem(FOTO + palette, JSON.stringify({ ...foto, ts: Date.now() })); } catch (e) { /* Speicher voll: Foto entfällt */ } },
    async fotoLaden(palette) { try { return JSON.parse(localStorage.getItem(FOTO + palette)) || null; } catch (e) { return null; } },
    async hoeheSchaetzen() { return { ok: false, fehler: "nicht_verbunden", text: "Nicht verbunden: ohne Schätzung." }; },
    async auffrischen() {},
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
      await sb.from("fotos").delete().neq("palette", ""); // fehlt die Tabelle noch, ist das kein Fehler für den Rest
      await loadAll();
    },
    // Vor einer Entscheidung am Handheld: diese Palette und die für sie reservierten Plätze frisch aus der Datenbank holen.
    // Schützt davor, mit einem alten Stand zu rechnen (Handy war im Hintergrund, das Büro hat inzwischen den Platz geändert).
    async auffrischen(palette) {
      try {
        await queue;
        const [pa, pl] = await Promise.all([sb.from("paletten").select("*").eq("id", palette).maybeSingle(), sb.from("plaetze").select("*").eq("reserviert", palette)]);
        if (pa.data) { const p = normPal(pa.data); state.pallets[p.id] = p; snap.set("p:" + p.id, JSON.stringify(p)); }
        for (const r of pl.data || []) { const s = normSlot(r); state.slots[s.code] = s; snap.set("s:" + s.code, JSON.stringify(s)); }
      } catch (e) { /* ohne Netz: mit dem vorhandenen Stand weiter */ }
    },
    // Foto der Höhenmessung (klein) samt Schätzung. Eigene Tabelle, nicht in den Live-Updates: der Rechner holt es bei Bedarf.
    async fotoSpeichern(palette, foto) {
      const r = await sb.from("fotos").upsert({ palette, bild: foto.bild || null, hoehe_ki: foto.hoehe_ki ?? null, grund: foto.grund || "", sicher: foto.sicher || "", modell: foto.modell || "", ts: Date.now() });
      return !r.error;
    },
    async fotoLaden(palette) {
      const r = await sb.from("fotos").select("bild,hoehe_ki,grund,sicher,modell,ts").eq("palette", palette).maybeSingle();
      return r.error || !r.data ? null : { ...r.data, hoehe_ki: num(r.data.hoehe_ki) };
    },
    // Fragt die Hintergrundfunktion "hoehe" (dort liegt der KI-Schlüssel). Liefert immer ein Objekt mit ok und, wenn nicht ok, einem Text.
    async hoeheSchaetzen(anfrage) {
      const ctl = new AbortController(), uhr = setTimeout(() => ctl.abort(), 45000);
      try {
        const r = await fetch(cfg.url + "/functions/v1/hoehe", { method: "POST", signal: ctl.signal,
          headers: { "Content-Type": "application/json", apikey: cfg.key, Authorization: "Bearer " + cfg.key }, body: JSON.stringify(anfrage) });
        let j = null; try { j = await r.json(); } catch (e) { /* keine JSON-Antwort */ }
        if (j && typeof j.ok === "boolean") return j;
        if (r.status === 404) return { ok: false, fehler: "keine_funktion", text: "In Supabase gibt es die Funktion „hoehe“ noch nicht." };
        if (r.status === 401 || r.status === 403) return { ok: false, fehler: "jwt", text: "Supabase lehnt den Aufruf ab: bei der Funktion „hoehe“ die Einstellung „Verify JWT“ ausschalten." };
        return { ok: false, fehler: "http", text: "Die Funktion antwortet mit Fehler " + r.status + "." };
      } catch (e) {
        // Fehlt die Funktion oder blockt Supabase den Aufruf, sieht das im Browser wie ein Netzfehler aus: darum der Hinweis für die Testseite.
        return e && e.name === "AbortError" ? { ok: false, fehler: "zeit", text: "Die Schätzung hat zu lange gedauert." }
          : { ok: false, fehler: "netz", text: "Die Schätzung ist nicht erreichbar.", hilfe: "In Supabase prüfen: Gibt es die Funktion „hoehe“, und ist bei ihr „Verify JWT“ ausgeschaltet?" };
      } finally { clearTimeout(uhr); }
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
