-- Nur die Tabelle für die Fotos der Höhenmessung nachrüsten (einmal im Supabase SQL Editor ausführen).
-- Ändert nichts an den vorhandenen Daten. In supabase/setup.sql ist dasselbe schon enthalten.
create table if not exists fotos (palette text primary key, bild text, hoehe_ki numeric, grund text, sicher text, modell text, ts bigint);
grant select, insert, update, delete on fotos to anon, authenticated;
alter table fotos enable row level security;
drop policy if exists prototyp_alles on fotos;
create policy prototyp_alles on fotos for all to anon, authenticated using (true) with check (true);
