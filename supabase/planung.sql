-- Nach crew.sql. Inhalte sind getrennt versioniert, private Daten bleiben im Orga-Bereich.
create table wb_team.redaktion (
  bereich text primary key check (bereich in ('bar','festival','programm','chronik','kasse','dienste')),
  version integer not null default 0,
  inhalt jsonb not null default '[]'
);
alter table wb_team.redaktion enable row level security;
revoke all on wb_team.redaktion from public,anon,authenticated;
insert into wb_team.redaktion (bereich) values ('bar'),('festival'),('programm'),('chronik'),('kasse'),('dienste');

alter table wb_team.orga add column verwaltung boolean not null default false;
alter table wb_team.einladungen add column abgesagt boolean not null default false;
alter table public.rsvps add column plan jsonb not null default '{}';

-- Mit der eigentlichen Zusage speichern, damit bei Netzfehlern kein halber Stand entsteht.
create function wb_team.zusage(p_voter uuid,p_name text,p_ticket text,p_note text,p_plan jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
  if p_plan is null or jsonb_typeof(p_plan) <> 'object' or
     p_plan - array['anreise','essen','zelt'] <> '{}'::jsonb or
     coalesce(p_plan->>'anreise','') not in ('','Freitag','Samstag','Sonntag') or
     coalesce(p_plan->>'essen','') not in ('','Gemischt','Vegetarisch','Vegan','Selbstversorgung') or
     coalesce(p_plan->>'zelt','') not in ('','Ja','Nein') or (p_ticket='day' and p_plan->>'zelt'='Ja')
    then raise exception 'Plan prüfen'; end if;
  perform public.upsert_rsvp(p_voter,p_name,p_ticket,p_note);
  update public.rsvps set plan=p_plan where voter_id=p_voter;
end;
$$;
create function public.upsert_rsvp(p_voter uuid,p_name text,p_ticket text,p_note text,p_plan jsonb)
returns void language sql security invoker set search_path='' as $$
  select wb_team.zusage(p_voter,p_name,p_ticket,p_note,p_plan)
$$;

create function wb_team.inhalte(intern boolean) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_object_agg(bereich,jsonb_build_object('version',version,'daten',inhalt))
  from wb_team.redaktion where intern or bereich in ('bar','festival','programm','chronik','dienste')
$$;
create function wb_team.oeffentlich() returns jsonb
language sql stable security definer set search_path='' as $$ select wb_team.inhalte(false) $$;
create function public.wb_plan() returns jsonb
language sql stable security invoker set search_path='' as $$ select wb_team.oeffentlich() $$;

-- Keine beliebigen Felder, verschachtelten Objekte oder Fremd-URLs in öffentlichen Inhalten.
create function wb_team.pruefen(teil text, daten jsonb)
returns void language plpgsql set search_path='' as $$
declare
  z jsonb;
  felder text[];
  pflicht text[];
  anzahl integer;
begin
  if daten is null or jsonb_typeof(daten)<>'array' or octet_length(daten::text)>100000 then
    raise exception 'Ungültige Eingabe'; end if;
  anzahl:=jsonb_array_length(daten);
  case teil
    when 'bar' then
      felder:=array['kategorie','name','cent']; pflicht:=felder;
      if anzahl not between 1 and 80 then raise exception 'Getränkekarte prüfen'; end if;
    when 'festival' then
      felder:=array['motto','datum','info']; pflicht:='{}';
      if anzahl<>1 then raise exception 'Festival prüfen'; end if;
    when 'programm' then
      felder:=array['tag','zeit','titel','notiz','rolle','name','genre','track','bio'];
      pflicht:=array['tag','zeit','titel'];
      if anzahl not between 1 and 90 or (select count(distinct (e->>'tag',e->>'zeit')) from jsonb_array_elements(daten) e)<>anzahl
        or (select count(distinct e->>'tag') from jsonb_array_elements(daten) e)<>3
        then raise exception 'Programm prüfen'; end if;
    when 'chronik' then
      felder:=array['jahr','titel','text']; pflicht:=felder;
      if anzahl>12 or (select count(distinct e->>'jahr') from jsonb_array_elements(daten) e)<>anzahl
        then raise exception 'Jahr doppelt'; end if;
    when 'kasse' then
      felder:=array['art','name','cent']; pflicht:=felder;
      if anzahl>500 then raise exception 'Zu viele Einträge'; end if;
    when 'dienste' then
      felder:=array['team','zeit']; pflicht:=array['team'];
      if anzahl<>4 or (select count(distinct e->>'team') from jsonb_array_elements(daten) e)<>4
        then raise exception 'Vier Teams erforderlich'; end if;
    else raise exception 'Bereich unbekannt';
  end case;
  for z in select value from jsonb_array_elements(daten) loop
    if jsonb_typeof(z)<>'object' or z-felder <> '{}'::jsonb
       or exists(select from unnest(pflicht) f where coalesce(btrim(z->>f),'')='')
       or exists(select from jsonb_each(z) x where x.key<>'cent' and
          (jsonb_typeof(x.value)<>'string' or length(z->>x.key)>case x.key when 'text' then 600 when 'info' then 320 when 'bio' then 240 when 'notiz' then 140 else 70 end))
      then raise exception 'Felder prüfen'; end if;
    if teil in ('bar','kasse') and (jsonb_typeof(z->'cent')<>'number' or (z->>'cent') !~ '^[0-9]{1,8}$'
      or (teil='bar' and (z->>'cent')::integer>99999)) then raise exception 'Betrag prüfen'; end if;
    if teil='kasse' and z->>'art' not in ('Ausgabe','Einnahme') then raise exception 'Buchung prüfen'; end if;
    if teil='festival' and coalesce(z->>'datum','')<>'' and
      ((z->>'datum') !~ '^2027-[0-9]{2}-[0-9]{2}$' or extract(isodow from (z->>'datum')::date)<>5)
      then raise exception 'Bitte einen Freitag 2027 wählen'; end if;
    if teil='programm' and (z->>'tag' not in ('Freitag','Samstag','Sonntag') or
      z->>'zeit' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or
      (z->>'tag'='Freitag' and z->>'zeit'<'06:00') or
      (coalesce(z->>'name','')<>'' and coalesce(z->>'rolle','')=''))
      then raise exception 'Zeit oder Slot prüfen'; end if;
    if teil='chronik' and z->>'jahr' !~ '^202[1-7]$' then raise exception 'Jahr prüfen'; end if;
    if teil='dienste' and not exists(select from wb_team.teams where team=z->>'team') then raise exception 'Team prüfen'; end if;
  end loop;
end;
$$;

create function wb_team.gast_plus(geraet uuid,aktion text,bereich text,code uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if aktion='absagen' then
    update wb_team.einladungen set abgesagt=true, eingeloest=now()
      where token_hash=sha256(convert_to(code::text,'UTF8')) and eingeloest is null and erstellt>now()-interval '90 days';
    if not found then raise exception 'Einladung ungültig'; end if;
    return wb_team.gast(geraet,'stand',null,null) || '{"abgesagt":true}'::jsonb;
  end if;
  return wb_team.gast(geraet,aktion,bereich,code);
end;
$$;
create or replace function public.wb_gast(geraet uuid default null, aktion text default 'stand', bereich text default null, code uuid default null)
returns jsonb language sql security invoker set search_path='' as $$ select wb_team.gast_plus(geraet,aktion,bereich,code) $$;

create function wb_team.redigieren(aktion text,ziel uuid,wert text,vorher text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  basis jsonb;
  dokument jsonb;
  teil text;
  adresse text;
  chef boolean;
begin
  -- Vor allen Zugriffen die Freigabe und aktive Sitzung in leitung prüfen.
  basis:=wb_team.leitung(case when aktion in ('speichern','zugang','sperren') then 'stand' else aktion end,ziel,wert,vorher);
  select o.verwaltung into chef from wb_team.orga o join auth.users u on lower(u.email)=o.email where u.id=auth.uid();
  if aktion='speichern' then
    dokument:=wert::jsonb;
    teil:=dokument->>'bereich';
    perform wb_team.pruefen(teil,dokument->'daten');
    update wb_team.redaktion set inhalt=dokument->'daten',version=version+1
      where bereich=teil and version=vorher::integer;
    if not found then raise sqlstate 'PT409' using message='Stand geändert'; end if;
  elsif aktion in ('zugang','sperren') then
    if chef is not true then raise insufficient_privilege; end if;
    adresse:=lower(btrim(wert));
    if adresse is null or length(adresse)>254 or adresse !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
      then raise exception 'E-Mail prüfen'; end if;
    if aktion='zugang' then
      insert into wb_team.orga(email) values(adresse) on conflict do nothing;
    else
      delete from wb_team.orga where email=adresse and not verwaltung;
    end if;
  end if;
  return basis || jsonb_build_object(
    'redaktion',wb_team.inhalte(true),
    'planung',coalesce((select jsonb_object_agg(p.id,r.plan) from wb_team.paesse p join public.rsvps r on r.voter_id=p.voter),'{}'),
    'absagen',coalesce((select jsonb_agg(id) from wb_team.einladungen where abgesagt),'[]'),
    'zugang',case when chef then (select jsonb_agg(jsonb_build_object('email',o.email,'verwaltung',o.verwaltung,
       'aktiv',exists(select from auth.users u where lower(u.email)=o.email and u.email_confirmed_at is not null and u.deleted_at is null))
       order by o.email) from wb_team.orga o) end
  );
end;
$$;
create or replace function public.wb_orga(aktion text default 'stand', ziel uuid default null, wert text default null, vorher text default null)
returns jsonb language sql security invoker set search_path='' as $$ select wb_team.redigieren(aktion,ziel,wert,vorher) $$;

revoke all on all functions in schema wb_team from public,anon,authenticated;
revoke all on function public.upsert_rsvp(uuid,text,text,text,jsonb),public.wb_plan() from public,anon,authenticated;
grant execute on function wb_team.oeffentlich(), public.wb_plan() to anon,authenticated;
grant execute on function wb_team.gast_plus(uuid,text,text,uuid),wb_team.zusage(uuid,text,text,text,jsonb),public.upsert_rsvp(uuid,text,text,text,jsonb) to anon;
grant execute on function wb_team.redigieren(text,uuid,text,text) to authenticated;
