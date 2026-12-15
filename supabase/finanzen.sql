-- Nach planung.sql. Keine Finanzdaten in den öffentlichen Redaktionsdokumenten.
create table wb_team.finanzen (
  teil text primary key check (teil in ('budget','tickets')),
  version integer not null default 0,
  daten jsonb not null
);
alter table wb_team.finanzen enable row level security;
revoke all on wb_team.finanzen from public,anon,authenticated;
insert into wb_team.finanzen(teil,daten) values
 ('budget','{"weekend":0,"day":0,"reserve":0,"kosten":[]}'),
 ('tickets','{"weekend":2500,"day":1000,"pool":"","sicht":"einladung"}');

-- Der zugesagte Preis bleibt bei Änderungen der Getränkekarte, der Ticketpreise
-- oder der Anreise erhalten. Erst der Wechsel der Ticketart holt den neuen Preis.
alter table public.rsvps add column preis_cent integer;
update public.rsvps set preis_cent = case ticket when 'weekend' then 2500 else 1000 end;
alter table public.rsvps alter column preis_cent set not null;

-- Kehrt ein Gast zum schon bezahlten Ticket zurück, zählt die tatsächlich
-- bestätigte Summe auch dann, wenn sich der Tarif inzwischen geändert hat.
alter table wb_team.paesse add column bezahlt_cent integer;
update wb_team.paesse set bezahlt_cent=case bezahlt_ticket when 'weekend' then 2500 else 1000 end
  where bezahlt_ticket is not null;
create function wb_team.bestaetigt_merken() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  new.bezahlt_cent:=(select preis_cent from public.rsvps where voter_id=new.voter and ticket=new.bezahlt_ticket);
  return new;
end;
$$;
create trigger preis_bei_bestaetigung before update of bezahlt_ticket on wb_team.paesse
for each row execute function wb_team.bestaetigt_merken();

create function wb_team.preis_merken() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' or new.ticket is distinct from old.ticket then
    select coalesce((select bezahlt_cent from wb_team.paesse
      where voter=new.voter_id and bezahlt_ticket=new.ticket), (daten->>new.ticket)::int)
      into strict new.preis_cent from wb_team.finanzen where teil='tickets';
  else
    new.preis_cent:=old.preis_cent;
  end if;
  return new;
end;
$$;
create trigger preis_bei_zusage before insert or update on public.rsvps
for each row execute function wb_team.preis_merken();

-- Dem Gast keine zwischenzeitlich geänderten Preise unterschieben.
create function wb_team.preis_zusage(p_voter uuid,p_name text,p_ticket text,p_note text,p_plan jsonb,p_cent integer)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform wb_team.zusage(p_voter,p_name,p_ticket,p_note,p_plan);
  if p_cent is distinct from (select preis_cent from public.rsvps where voter_id=p_voter) then
    raise sqlstate 'PT409' using message='Ticketpreis geändert';
  end if;
end;
$$;
create function public.upsert_rsvp(p_voter uuid,p_name text,p_ticket text,p_note text,p_plan jsonb,p_cent integer)
returns void language sql security invoker set search_path='' as $$
  select wb_team.preis_zusage(p_voter,p_name,p_ticket,p_note,p_plan,p_cent)
$$;

create or replace function wb_team.oeffentlich() returns jsonb
language sql stable security definer set search_path='' as $$
  select wb_team.inhalte(false) || jsonb_build_object('preise',
    jsonb_build_object('weekend',daten->'weekend','day',daten->'day'))
  from wb_team.finanzen where teil='tickets'
$$;

create function wb_team.gastbeitrag(geraet uuid,aktion text,bereich text,code uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  antwort jsonb;
  preis integer;
  art text;
  config jsonb;
  pruefen boolean;
  rueckkehr jsonb;
begin
  antwort:=wb_team.gast_plus(geraet,aktion,bereich,code);
  if antwort->>'dabei'='true' then
    select preis_cent,ticket into preis,art from public.rsvps where voter_id=geraet;
    select bezahlt_ticket is not null and antwort->>'bezahlt'='false',
      case when bezahlt_ticket<>art then jsonb_build_object(bezahlt_ticket,bezahlt_cent) else '{}'::jsonb end
      into pruefen,rueckkehr from wb_team.paesse where voter=geraet;
    antwort:=antwort || jsonb_build_object('preis',preis,'ticket',art,'abweichung',pruefen,'rueckkehr',rueckkehr);
    select daten into config from wb_team.finanzen where teil='tickets';
    if not pruefen and preis>0 and antwort->>'bezahlt'='false' and config->>'pool'<>''
      and (config->>'sicht'='zusage' or antwort->>'verbunden'='true') then
      antwort:=antwort || jsonb_build_object('pool',config->>'pool');
    end if;
  end if;
  return antwort;
end;
$$;

create or replace function public.wb_gast(geraet uuid default null, aktion text default 'stand', bereich text default null, code uuid default null)
returns jsonb language sql security invoker set search_path='' as $$ select wb_team.gastbeitrag(geraet,aktion,bereich,code) $$;

create function wb_team.geld_pruefen(teil text, daten jsonb) returns void
language plpgsql set search_path='' as $$
declare
  z jsonb;
  feld text;
begin
  if jsonb_typeof(daten) is distinct from 'object' or octet_length(daten::text)>80000 then raise exception 'Eingabe prüfen'; end if;
  foreach feld in array array['weekend','day'] loop
    if jsonb_typeof(daten->feld) is distinct from 'number' or (daten->>feld) !~ '^[0-9]{1,5}$' then raise exception 'Zahl prüfen'; end if;
  end loop;
  if teil='tickets' then
    if daten-array['weekend','day','sicht','pool'] <> '{}'::jsonb or
      coalesce(daten->>'sicht','') not in ('einladung','zusage') or
      jsonb_typeof(daten->'pool') is distinct from 'string' or length(daten->>'pool')>600 or
      (daten->>'pool'<>'' and (daten->>'pool') !~ '^https://((www[.])?paypal[.]com|paypal[.]me)/([a-z]{2}/)?pools?/(c/)?[A-Za-z0-9_-]+/?$')
      then raise exception 'Pool prüfen'; end if;
  elsif teil='budget' then
    if daten-array['weekend','day','reserve','kosten'] <> '{}'::jsonb or
       jsonb_typeof(daten->'reserve') is distinct from 'number' or (daten->>'reserve') !~ '^[0-9]{1,3}$'
       or (daten->>'reserve')::integer>100 or (daten->>'weekend')::integer+(daten->>'day')::integer>10000 or
       jsonb_typeof(daten->'kosten') is distinct from 'array' or jsonb_array_length(daten->'kosten')>200
       then raise exception 'Plan prüfen'; end if;
    for z in select value from jsonb_array_elements(daten->'kosten') loop
      if jsonb_typeof(z)<>'object' or z-array['name','cent','basis','datum']<>'{}'::jsonb
        or jsonb_typeof(z->'name') is distinct from 'string' or length(btrim(z->>'name')) not between 1 and 70
        or jsonb_typeof(z->'cent') is distinct from 'number' or (z->>'cent') !~ '^[0-9]{1,8}$'
        or coalesce(z->>'basis','') not in ('fix','kopf','weekend','day')
        or jsonb_typeof(z->'datum') is distinct from 'string'
        or (z->>'datum' <> '' and ((z->>'datum') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or (z->>'datum')::date is null))
        then raise exception 'Kosten prüfen'; end if;
    end loop;
  else raise exception 'Bereich unbekannt'; end if;
end;
$$;

create function wb_team.orgageld(aktion text,ziel uuid,wert text,vorher text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  antwort jsonb;
  dokument jsonb;
  plan jsonb;
  nr integer;
  betrag integer;
  buchung jsonb;
begin
  -- redigieren prüft zuerst die aktuelle Orga-Sitzung und E-Mail-Freigabe.
  antwort:=wb_team.redigieren(case when aktion in ('tickets','budget','verbuchen') then 'stand' else aktion end,ziel,wert,vorher);
  if aktion in ('tickets','budget') then
    dokument:=wert::jsonb;
    perform wb_team.geld_pruefen(aktion,dokument);
    update wb_team.finanzen set daten=dokument,version=version+1 where teil=aktion and version=vorher::integer;
    if not found then raise sqlstate 'PT409' using message='Stand geändert'; end if;
  elsif aktion='verbuchen' then
    -- Die Umbuchung gelingt ganz oder gar nicht. Wiederholungen mit alter
    -- Version können dadurch keinen zweiten Kassenposten erzeugen.
    select daten into plan from wb_team.finanzen where teil='budget' and version=vorher::integer for update;
    if not found then raise sqlstate 'PT409' using message='Stand geändert'; end if;
    nr:=(wert::jsonb->>'nr')::integer;
    betrag:=(wert::jsonb->>'cent')::integer;
    if nr is null or nr<0 or nr>=jsonb_array_length(plan->'kosten') or betrag is null or betrag not between 0 and 99999999
       then raise exception 'Buchung prüfen'; end if;
    buchung:=jsonb_build_object('art','Ausgabe','cent',betrag,'name',plan->'kosten'->nr->>'name');
    update wb_team.redaktion set inhalt=inhalt||jsonb_build_array(buchung),version=version+1
      where bereich='kasse' and version=(wert::jsonb->>'kasse')::integer;
    if not found then raise sqlstate 'PT409' using message='Kasse geändert'; end if;
    perform wb_team.pruefen('kasse',(select inhalt from wb_team.redaktion where bereich='kasse'));
    update wb_team.finanzen set daten=plan #- array['kosten',nr::text],version=version+1 where teil='budget';
    antwort:=jsonb_set(antwort,'{redaktion}',wb_team.inhalte(true));
  end if;
  return antwort || jsonb_build_object(
    'betraege',coalesce((select jsonb_object_agg(p.id,r.preis_cent) from wb_team.paesse p join public.rsvps r on r.voter_id=p.voter),'{}'),
    'finanzen',(select jsonb_object_agg(teil,jsonb_build_object('version',version,'daten',daten)) from wb_team.finanzen)
  );
end;
$$;
create or replace function public.wb_orga(aktion text default 'stand', ziel uuid default null, wert text default null, vorher text default null)
returns jsonb language sql security invoker set search_path='' as $$ select wb_team.orgageld(aktion,ziel,wert,vorher) $$;

revoke all on function wb_team.gast_plus(uuid,text,text,uuid),wb_team.redigieren(text,uuid,text,text),
  wb_team.bestaetigt_merken(),wb_team.preis_merken(),wb_team.geld_pruefen(text,jsonb),wb_team.gastbeitrag(uuid,text,text,uuid),
  wb_team.orgageld(text,uuid,text,text),wb_team.preis_zusage(uuid,text,text,text,jsonb,integer),
  public.upsert_rsvp(uuid,text,text,text,jsonb,integer) from public,anon,authenticated;
grant execute on function wb_team.gastbeitrag(uuid,text,text,uuid),
  wb_team.preis_zusage(uuid,text,text,text,jsonb,integer),public.upsert_rsvp(uuid,text,text,text,jsonb,integer) to anon;
grant execute on function wb_team.orgageld(text,uuid,text,text) to authenticated;
