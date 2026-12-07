// Erzeugt supabase/setup.sql aus daten.js:  bun tools/setup-sql.mjs > supabase/setup.sql
import { PLAETZE, PALETTEN } from "../daten.js";

const q = v => v == null ? "null" : typeof v === "number" ? String(v) : "'" + String(v).replace(/'/g, "''") + "'";
const out = [];
out.push(`-- Einlagerung Prototyp: Tabellen, Rechte, Live-Updates, Startdaten.
-- Erzeugt aus daten.js mit tools/setup-sql.mjs. Einmal im Supabase SQL Editor ausführen.
-- Nochmal ausführen setzt alles auf den Start zurück (dasselbe wie "Testdaten zurücksetzen" in der App).

create table if not exists plaetze (code text primary key, gang text, feld int, ebene int, pos int, hmax numeric, barcode text, belegt text, reserviert text, pruefen boolean default false);
create table if not exists paletten (id text primary key, barcode text, artikel text, hoehe_erwartet numeric, hoehe numeric, status text, geplant text, gescannt text, lieferung text, ts bigint, pruefen boolean default false, hinweis text default '', grund text default '');
create table if not exists ereignisse (id bigint generated always as identity primary key, ts bigint, typ text, palette text, platz text, ergebnis text, geraet text);
create table if not exists sitzung (id text primary key, schritt text, palette text, ziel text, hinweis text, ts bigint);
-- Foto der Höhenmessung (klein, als Text) und was die KI geschätzt hat. Nicht in den Live-Updates.
create table if not exists fotos (palette text primary key, bild text, hoehe_ki numeric, grund text, sicher text, modell text, ts bigint);

-- Für die Web-API freigeben (falls beim Anlegen nicht automatisch passiert)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on plaetze, paletten, ereignisse, sitzung, fotos to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

-- Prototyp mit Testdaten: wer den Projektschlüssel hat, darf lesen und schreiben.
alter table plaetze enable row level security;
alter table paletten enable row level security;
alter table ereignisse enable row level security;
alter table sitzung enable row level security;
alter table fotos enable row level security;`);
for (const t of ["plaetze", "paletten", "ereignisse", "sitzung", "fotos"]) {
  out.push(`drop policy if exists prototyp_alles on ${t};`);
  out.push(`create policy prototyp_alles on ${t} for all to anon, authenticated using (true) with check (true);`);
}
out.push(`
-- Live-Updates an alle offenen Geräte
do $$ begin
  begin alter publication supabase_realtime add table plaetze; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table paletten; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table ereignisse; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table sitzung; exception when duplicate_object then null; end;
end $$;

-- Startdaten
delete from ereignisse; delete from sitzung; delete from paletten; delete from plaetze; delete from fotos;`);
for (let i = 0; i < PLAETZE.length; i += 200) {
  const rows = PLAETZE.slice(i, i + 200).map(p => "(" + [p.code, p.gang, p.feld, p.ebene, p.pos, p.hmax, p.barcode, p.belegt].map(q).join(",") + ")");
  out.push("insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values\n" + rows.join(",\n") + ";");
}
const now = "(extract(epoch from now())*1000)::bigint";
for (let i = 0; i < PALETTEN.length; i += 200) {
  const rows = PALETTEN.slice(i, i + 200).map(p => {
    const ts = p.alter_min == null ? "null" : `${now} - ${p.alter_min}*60000`;
    const hoehe = p.status === "eingelagert" ? q(p.hoehe_erwartet) : "null";
    return "(" + [q(p.id), q(p.barcode), q(p.artikel), q(p.hoehe_erwartet), hoehe, q(p.status), q(p.gescannt), q(p.gescannt), q(p.lieferung), ts].join(",") + ")";
  });
  out.push("insert into paletten (id,barcode,artikel,hoehe_erwartet,hoehe,status,geplant,gescannt,lieferung,ts) values\n" + rows.join(",\n") + ";");
}
out.push(`insert into sitzung (id,schritt,ts) values ('hand','aufgaben',${now});`);
console.log(out.join("\n"));
