-- Einlagerung Prototyp: Tabellen, Rechte, Live-Updates, Startdaten.
-- Einmal im Supabase SQL Editor ausführen. Nochmal ausführen setzt alles auf den Start zurück.

create table if not exists plaetze (code text primary key, gang text, feld int, ebene int, pos int, hmax numeric, barcode text, belegt text, reserviert text, pruefen boolean default false);
create table if not exists paletten (id text primary key, barcode text, artikel text, hoehe_erwartet numeric, hoehe numeric, status text, geplant text, gescannt text, lieferung text, ts bigint, pruefen boolean default false, hinweis text default '', grund text default '');
create table if not exists ereignisse (id bigint generated always as identity primary key, ts bigint, typ text, palette text, platz text, ergebnis text, geraet text);
create table if not exists sitzung (id text primary key, schritt text, palette text, ziel text, hinweis text, ts bigint);

-- Für die Web-API freigeben (falls beim Anlegen nicht automatisch passiert)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on plaetze, paletten, ereignisse, sitzung to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

-- Prototyp mit Testdaten: wer den Projektschlüssel hat, darf lesen und schreiben.
alter table plaetze enable row level security;
alter table paletten enable row level security;
alter table ereignisse enable row level security;
alter table sitzung enable row level security;
drop policy if exists prototyp_alles on plaetze;
create policy prototyp_alles on plaetze for all to anon, authenticated using (true) with check (true);
drop policy if exists prototyp_alles on paletten;
create policy prototyp_alles on paletten for all to anon, authenticated using (true) with check (true);
drop policy if exists prototyp_alles on ereignisse;
create policy prototyp_alles on ereignisse for all to anon, authenticated using (true) with check (true);
drop policy if exists prototyp_alles on sitzung;
create policy prototyp_alles on sitzung for all to anon, authenticated using (true) with check (true);

-- Live-Updates an alle offenen Geräte
do $$ begin
  begin alter publication supabase_realtime add table plaetze; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table paletten; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table ereignisse; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table sitzung; exception when duplicate_object then null; end;
end $$;

-- Startdaten
delete from ereignisse; delete from sitzung; delete from paletten; delete from plaetze;
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-04-1-1','A',4,1,1,2.0,'A-04-1-1','LE-008');
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-04-1-2','A',4,1,2,2.0,'A-04-1-2',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-04-1-3','A',4,1,3,2.0,'A-04-1-3','LE-009');
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-04-2-1','A',4,2,1,1.5,'A-04-2-1',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-04-2-2','A',4,2,2,1.5,'A-04-2-2',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-04-2-3','A',4,2,3,1.5,'A-04-2-3',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-04-3-1','A',4,3,1,1.5,'A-04-3-1',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-04-3-2','A',4,3,2,1.5,'A-04-3-2',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-04-3-3','A',4,3,3,1.5,'A-04-3-3','LE-021');
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-04-4-1','A',4,4,1,1.0,'A-04-4-1','LE-018');
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-04-4-2','A',4,4,2,1.0,'A-04-4-2','LE-020');
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-04-4-3','A',4,4,3,1.0,'A-04-4-3',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-05-1-1','A',5,1,1,2.0,'A-05-1-1',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-05-1-2','A',5,1,2,2.0,'A-05-1-2','LE-014');
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-05-1-3','A',5,1,3,2.0,'A-05-1-3',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-05-2-1','A',5,2,1,1.5,'A-05-2-1','LE-013');
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-05-2-2','A',5,2,2,1.5,'A-05-2-2',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-05-2-3','A',5,2,3,1.5,'A-05-2-3',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-05-3-1','A',5,3,1,1.5,'A-05-3-1',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-05-3-2','A',5,3,2,1.5,'A-05-3-2',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-05-3-3','A',5,3,3,1.5,'A-05-3-3',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-05-4-1','A',5,4,1,1.0,'A-05-4-1','LE-019');
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-05-4-2','A',5,4,2,1.0,'A-05-4-2',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-05-4-3','A',5,4,3,1.0,'A-05-4-3',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-06-1-1','A',6,1,1,2.0,'A-06-1-1','LE-016');
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-06-1-2','A',6,1,2,2.0,'A-06-1-2',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-06-1-3','A',6,1,3,2.0,'A-06-1-3',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-06-2-1','A',6,2,1,1.5,'A-06-2-1',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-06-2-2','A',6,2,2,1.5,'A-06-2-2',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-06-2-3','A',6,2,3,1.5,'A-06-2-3','LE-017');
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-06-3-1','A',6,3,1,1.5,'A-06-3-1',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-06-3-2','A',6,3,2,1.5,'A-06-3-2','LE-015');
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-06-3-3','A',6,3,3,1.5,'A-06-3-3',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-06-4-1','A',6,4,1,1.0,'A-06-4-1',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-06-4-2','A',6,4,2,1.0,'A-06-4-2',null);
insert into plaetze (code,gang,feld,ebene,pos,hmax,barcode,belegt) values ('A-06-4-3','A',6,4,3,1.0,'A-06-4-3',null);
insert into paletten (id,barcode,artikel,hoehe_erwartet,hoehe,status,geplant,gescannt,lieferung,ts) values ('LE-008','LE-008','40218-11',1.8,1.8,'eingelagert','A-04-1-1','A-04-1-1','1',(extract(epoch from now())*1000)::bigint - 1500*60000);
insert into paletten (id,barcode,artikel,hoehe_erwartet,hoehe,status,geplant,gescannt,lieferung,ts) values ('LE-009','LE-009','30777-04',1.65,1.65,'eingelagert','A-04-1-3','A-04-1-3','1',(extract(epoch from now())*1000)::bigint - 1480*60000);
insert into paletten (id,barcode,artikel,hoehe_erwartet,hoehe,status,geplant,gescannt,lieferung,ts) values ('LE-013','LE-013','55310-02',1.4,1.4,'eingelagert','A-05-2-1','A-05-2-1','1',(extract(epoch from now())*1000)::bigint - 1400*60000);
insert into paletten (id,barcode,artikel,hoehe_erwartet,hoehe,status,geplant,gescannt,lieferung,ts) values ('LE-014','LE-014','61902-03',1.9,1.9,'eingelagert','A-05-1-2','A-05-1-2','1',(extract(epoch from now())*1000)::bigint - 1380*60000);
insert into paletten (id,barcode,artikel,hoehe_erwartet,hoehe,status,geplant,gescannt,lieferung,ts) values ('LE-015','LE-015','88120-07',1.2,1.2,'eingelagert','A-06-3-2','A-06-3-2','1',(extract(epoch from now())*1000)::bigint - 1300*60000);
insert into paletten (id,barcode,artikel,hoehe_erwartet,hoehe,status,geplant,gescannt,lieferung,ts) values ('LE-018','LE-018','72450-01',0.85,0.85,'eingelagert','A-04-4-1','A-04-4-1','1',(extract(epoch from now())*1000)::bigint - 1450*60000);
insert into paletten (id,barcode,artikel,hoehe_erwartet,hoehe,status,geplant,gescannt,lieferung,ts) values ('LE-016','LE-016','40218-11',1.75,1.75,'eingelagert','A-06-1-1','A-06-1-1','2',(extract(epoch from now())*1000)::bigint - 150*60000);
insert into paletten (id,barcode,artikel,hoehe_erwartet,hoehe,status,geplant,gescannt,lieferung,ts) values ('LE-017','LE-017','30777-04',1.3,1.3,'eingelagert','A-06-2-3','A-06-2-3','2',(extract(epoch from now())*1000)::bigint - 120*60000);
insert into paletten (id,barcode,artikel,hoehe_erwartet,hoehe,status,geplant,gescannt,lieferung,ts) values ('LE-019','LE-019','72450-01',0.8,0.8,'eingelagert','A-05-4-1','A-05-4-1','2',(extract(epoch from now())*1000)::bigint - 95*60000);
insert into paletten (id,barcode,artikel,hoehe_erwartet,hoehe,status,geplant,gescannt,lieferung,ts) values ('LE-020','LE-020','72450-01',0.95,0.95,'eingelagert','A-04-4-2','A-04-4-2','2',(extract(epoch from now())*1000)::bigint - 80*60000);
insert into paletten (id,barcode,artikel,hoehe_erwartet,hoehe,status,geplant,gescannt,lieferung,ts) values ('LE-021','LE-021','55310-02',1.1,1.1,'eingelagert','A-04-3-3','A-04-3-3','2',(extract(epoch from now())*1000)::bigint - 70*60000);
insert into paletten (id,barcode,artikel,hoehe_erwartet,hoehe,status,geplant,gescannt,lieferung,ts) values ('LE-022','LE-022','88120-07',1.34,null,'erwartet',null,null,'3',null);
insert into paletten (id,barcode,artikel,hoehe_erwartet,hoehe,status,geplant,gescannt,lieferung,ts) values ('LE-023','LE-023','61902-03',1.85,null,'erwartet',null,null,'3',null);
insert into paletten (id,barcode,artikel,hoehe_erwartet,hoehe,status,geplant,gescannt,lieferung,ts) values ('LE-024','LE-024','72450-01',0.9,null,'erwartet',null,null,'3',null);
insert into paletten (id,barcode,artikel,hoehe_erwartet,hoehe,status,geplant,gescannt,lieferung,ts) values ('LE-025','LE-025','55310-02',1.2,null,'erwartet',null,null,'3',null);
insert into sitzung (id,schritt,ts) values ('hand','aufgaben',(extract(epoch from now())*1000)::bigint);
