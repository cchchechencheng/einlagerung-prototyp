// Supabase Edge Function "hoehe": schätzt aus einem Foto vom Handheld die Höhe einer beladenen Palette.
// Der KI-Schlüssel steht nur hier im Hintergrund (Supabase → Edge Functions → Secrets), nie in der Webseite.
//
// Einrichten (einmal, im Supabase Dashboard):
//   1. Edge Functions → Deploy a new function → Via Editor → Name: hoehe → diesen Code einfügen → Deploy.
//   2. Bei der Funktion "Verify JWT" ausschalten (der Zugang wird unten im Code geprüft).
//   3. Edge Functions → Secrets: ANTHROPIC_API_KEY = der Schlüssel aus console.anthropic.com
//      (optional HOEHE_MODELL, z. B. claude-sonnet-5-5 oder claude-haiku-5-5, wenn es schneller gehen soll).
//
// Anfrage (POST, JSON):  { bild: "<JPEG als Base64>", artikel?: "72450", name?: "Druckerpapier A4" }  oder  { probe: true }
// Antwort (JSON):        { ok: true, hoehe, lagen, palette, sicher, grund, modell, ms }  oder  { ok: false, fehler, text }
import Anthropic from "npm:@anthropic-ai/sdk@^1.17.0";

const MODELL = Deno.env.get("HOEHE_MODELL") || "claude-opus-5-5";
const MAX_BILD = 1_400_000; // Zeichen Base64, etwa 1 MB Bild

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Zugang: nur wer den Projektschlüssel hat (derselbe, der in der App eingetragen ist).
// Geprüft wird, indem die Datenbank des Projekts mit diesem Schlüssel gefragt wird; ein gültiger Schlüssel wird gemerkt.
const bekannt = new Set<string>();
async function zugang(req: Request): Promise<boolean> {
  const key = req.headers.get("apikey") || (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!key || key.length < 20) return false;
  if (bekannt.has(key)) return true;
  const url = Deno.env.get("SUPABASE_URL");
  if (!url) return false;
  try {
    const r = await fetch(url + "/rest/v1/sitzung?select=id&limit=1", { headers: { apikey: key, Authorization: "Bearer " + key } });
    if (r.ok) { bekannt.add(key); return true; }
  } catch (_e) { /* unten: kein Zugang */ }
  return false;
}

const ANWEISUNG = `Du schätzt für ein Lager die Gesamthöhe einer beladenen Palette aus einem einzigen Foto. Das Foto macht ein Mensch mit einem Handgerät im Wareneingang.

Gesucht ist die Höhe vom Boden bis zur Oberkante der Ladung, in Metern. Das Lager braucht sie, um ein Regalfach zu wählen; die Fächer sind 1,00 m, 1,50 m und 2,00 m hoch. Wichtig ist deshalb vor allem, auf welcher Seite dieser Grenzen die Palette liegt.

So gehst du vor:
- Nimm Dinge mit bekannter Größe als Maßstab. Eine Europalette ist 1,20 m × 0,80 m groß und 0,144 m hoch. Die Holzpalette zählt zur Gesamthöhe.
- Zähle, wenn möglich, die Lagen der Kartons und schätze die Höhe einer Lage im Verhältnis zur Palette.
- Beachte die Perspektive: von schräg oben aufgenommen wirkt die Ladung niedriger, als sie ist.
- Wenn die Palette oder die Oberkante nicht ganz im Bild ist, schätze trotzdem und setze die Sicherheit auf "niedrig".
- Ist gar keine Palette zu sehen, setze palette_erkannt auf false. Steht ein anderer einzelner Gegenstand auf dem Boden, schätze dessen Höhe und nenne, woran du dich orientiert hast; sonst gib für hoehe_m null zurück.

Die Begründung ist ein kurzer deutscher Satz für den Menschen am Gerät: was du gesehen und womit du gerechnet hast, zum Beispiel "4 Lagen Kartons zu je etwa 0,30 m auf einer Europalette". Keine Entschuldigungen, keine Hinweise auf dich selbst.`;

const SCHEMA = {
  type: "object",
  properties: {
    palette_erkannt: { type: "boolean" },
    lagen: { anyOf: [{ type: "integer" }, { type: "null" }] },
    hoehe_m: { anyOf: [{ type: "number" }, { type: "null" }] },
    sicherheit: { type: "string", enum: ["hoch", "mittel", "niedrig"] },
    begruendung: { type: "string" },
  },
  required: ["palette_erkannt", "lagen", "hoehe_m", "sicherheit", "begruendung"],
  additionalProperties: false,
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, fehler: "methode", text: "Nur POST." }, 405);
  if (!(await zugang(req))) return json({ ok: false, fehler: "zugang", text: "Projektschlüssel fehlt oder ist falsch." }, 401);

  let body: { bild?: string; artikel?: string; name?: string; probe?: boolean };
  try { body = await req.json(); } catch (_e) { return json({ ok: false, fehler: "anfrage", text: "Kein gültiges JSON." }); }

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  // Probe aus der Testseite der App: erreichbar? Schlüssel hinterlegt? Kostet nichts.
  if (body.probe) return json({ ok: true, probe: true, schluessel: !!apiKey, modell: MODELL });
  if (!apiKey) return json({ ok: false, fehler: "kein_schluessel", text: "In Supabase ist noch kein ANTHROPIC_API_KEY hinterlegt." });

  const bild = typeof body.bild === "string" ? body.bild.replace(/^data:image\/jpeg;base64,/, "") : "";
  if (bild.length < 1000 || bild.length > MAX_BILD) return json({ ok: false, fehler: "bild", text: "Foto fehlt oder ist zu groß." });

  const ware = [body.artikel ? "SN " + String(body.artikel).slice(0, 20) : "", body.name ? String(body.name).slice(0, 80) : ""].filter(Boolean).join(", ");
  const client = new Anthropic({ apiKey });
  const start = Date.now();
  try {
    const antwort = await client.messages.create({
      model: MODELL,
      max_tokens: 4000,
      system: ANWEISUNG,
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: bild } },
          { type: "text", text: "Schätze die Gesamthöhe dieser Palette." + (ware ? " Laut Lieferschein liegt darauf: " + ware + "." : "") },
        ],
      }],
    });
    if (antwort.stop_reason === "refusal") return json({ ok: false, fehler: "abgelehnt", text: "Das Modell hat dieses Foto nicht ausgewertet." });
    if (antwort.stop_reason === "max_tokens") return json({ ok: false, fehler: "modell", text: "Die Antwort war unvollständig." });
    let text = "";
    for (const block of antwort.content) if (block.type === "text") text += block.text;
    const r = JSON.parse(text) as { palette_erkannt: boolean; lagen: number | null; hoehe_m: number | null; sicherheit: string; begruendung: string };
    const hoehe = typeof r.hoehe_m === "number" && r.hoehe_m > 0.05 && r.hoehe_m < 4 ? Math.round(r.hoehe_m * 100) / 100 : null;
    return json({ ok: true, hoehe, lagen: r.lagen, palette: !!r.palette_erkannt, sicher: r.sicherheit, grund: String(r.begruendung || "").slice(0, 240), modell: antwort.model, ms: Date.now() - start });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return json({ ok: false, fehler: "schluessel_falsch", text: "Der hinterlegte ANTHROPIC_API_KEY wird nicht angenommen." });
    if (e instanceof Anthropic.RateLimitError) return json({ ok: false, fehler: "limit", text: "Gerade zu viele Anfragen. Gleich noch einmal versuchen." });
    if (e instanceof Anthropic.APIError) return json({ ok: false, fehler: "modell", text: "Fehler beim Modell (" + e.status + ")." });
    return json({ ok: false, fehler: "modell", text: "Die Schätzung ist fehlgeschlagen." });
  }
});
