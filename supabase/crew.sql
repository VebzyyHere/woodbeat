-- Erweiterung nach setup.sql. Die alten RPCs und Zusagen bleiben erhalten.
create schema wb_team;
revoke all on schema wb_team from public, anon, authenticated;
grant usage on schema wb_team to anon, authenticated;

create table wb_team.orga (
  email text primary key check (email = lower(btrim(email)) and email like '%@%')
);
create table wb_team.teams (
  team text primary key,
  offen boolean not null default true
);
insert into wb_team.teams(team) values ('aufbau'),('bar'),('essen'),('abbau');

-- Die Orga bekommt eine eigene ID, niemals den Geräte-Schlüssel einer Person.
create table wb_team.paesse (
  id uuid primary key default gen_random_uuid(),
  voter uuid not null unique references public.rsvps(voter_id) on delete cascade,
  bezahlt_ticket text,
  bezahlt_name text
);
create table wb_team.wuensche (
  id uuid primary key default gen_random_uuid(),
  pass uuid not null references wb_team.paesse on delete cascade,
  team text not null references wb_team.teams,
  entscheidung text not null default 'offen' check (entscheidung in ('offen','ja','nein')),
  unique(pass, team)
);
create table wb_team.einladungen (
  id uuid primary key default gen_random_uuid(),
  kuerzel text not null check (char_length(btrim(kuerzel)) between 1 and 40),
  von uuid not null,
  token_hash bytea unique not null,
  erstellt timestamptz not null default now(),
  eingeloest timestamptz,
  pass uuid unique references wb_team.paesse on delete set null
);
alter table wb_team.orga enable row level security;
alter table wb_team.teams enable row level security;
alter table wb_team.paesse enable row level security;
alter table wb_team.wuensche enable row level security;
alter table wb_team.einladungen enable row level security;
revoke all on all tables in schema wb_team from public, anon, authenticated;

-- Gäste bekommen nur offene Teams sowie den Status des eigenen Geräts.
create function wb_team.gast(geraet uuid, aktion text, bereich text, code uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  eintrag public.rsvps%rowtype;
  karte wb_team.paesse%rowtype;
begin
  if aktion not in ('stand','helfen','zurueck','einloesen') or aktion is null then
    raise exception 'Unbekannte Aktion';
  end if;
  if geraet is not null then
    select * into eintrag from public.rsvps where voter_id = geraet for update;
    if found then
      insert into wb_team.paesse(voter) values (geraet) on conflict do nothing;
      select * into karte from wb_team.paesse where voter = geraet;
    end if;
  end if;
  if aktion <> 'stand' and karte.id is null then raise exception 'Zusage fehlt'; end if;
  if aktion = 'helfen' then
    perform 1 from wb_team.teams where team = bereich and offen for update;
    if not found then raise exception 'Team voll'; end if;
    insert into wb_team.wuensche(pass,team) values (karte.id,bereich)
      on conflict do nothing;
  elsif aktion = 'zurueck' then
    delete from wb_team.wuensche where pass = karte.id and team = bereich;
  elsif aktion = 'einloesen' then
    update wb_team.einladungen set pass = karte.id, eingeloest = now()
      where token_hash = sha256(convert_to(code::text,'UTF8'))
        and eingeloest is null and erstellt > now() - interval '90 days';
    if not found then raise exception 'Link abgelaufen'; end if;
  end if;
  return jsonb_build_object(
    'teams', (select jsonb_object_agg(team,offen) from wb_team.teams),
    'dabei', karte.id is not null,
    'bezahlt', coalesce(karte.bezahlt_ticket = eintrag.ticket and karte.bezahlt_name = eintrag.name,false),
    'wunsch', coalesce((select jsonb_object_agg(team,entscheidung) from wb_team.wuensche where pass = karte.id),'{}'),
    'verbunden', exists(select from wb_team.einladungen where pass = karte.id)
  );
end;
$$;

-- Anmeldungen alleine verleihen keine Rechte. Freigabe und Sitzung bei
-- jeder Anfrage erneut prüfen, auch bei noch nicht abgelaufenen JWTs.
create function wb_team.leitung(aktion text, ziel uuid, wert text, vorher text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  nutzer uuid := auth.uid();
  token uuid;
  person public.rsvps%rowtype;
begin
  if nutzer is null or not exists (
    select from auth.users u
      join wb_team.orga o on o.email = lower(u.email)
      join auth.sessions s on s.user_id = u.id
    where u.id = nutzer and u.email_confirmed_at is not null
      and s.id = (auth.jwt()->>'session_id')::uuid and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= now())
      and (s.not_after is null or s.not_after > now())
  ) then raise insufficient_privilege using message = 'Keine Orga-Freigabe'; end if;

  case aktion
    when 'stand' then null;
    when 'entscheiden' then
      update wb_team.wuensche set entscheidung = wert where id = ziel and entscheidung = vorher;
      if not found then raise exception 'Wunsch geändert'; end if;
    when 'team' then
      update wb_team.teams set offen = not offen where team = wert and offen = vorher::boolean;
      if not found then raise exception 'Team geändert'; end if;
    when 'beitrag' then
      select r.* into strict person from public.rsvps r join wb_team.paesse p on r.voter_id=p.voter
        where p.id = ziel for update of r;
      if person.updated_at is distinct from vorher::timestamptz or wert not in ('ja','nein') then
        raise exception 'Zusage geändert';
      end if;
      update wb_team.paesse set bezahlt_ticket = case when wert='ja' then person.ticket end,
        bezahlt_name = case when wert='ja' then person.name end where id = ziel;
    when 'einladen' then
      token := gen_random_uuid();
      insert into wb_team.einladungen(kuerzel,von,token_hash)
        values (btrim(wert),nutzer,sha256(convert_to(token::text,'UTF8')));
    when 'widerrufen' then
      delete from wb_team.einladungen where id=ziel and eingeloest is null;
      if not found then raise exception 'Bereits eingelöst'; end if;
    else raise exception 'Unbekannte Aktion';
  end case;
  insert into wb_team.paesse(voter) select voter_id from public.rsvps on conflict do nothing;
  return jsonb_build_object(
    'code',token,
    'teams',(select jsonb_object_agg(team,offen) from wb_team.teams),
    'gaeste',coalesce((select jsonb_agg(jsonb_build_object(
      'id',p.id,'name',r.name,'ticket',r.ticket,'notiz',r.note,'stand',r.updated_at,
      'bezahlt',coalesce(p.bezahlt_ticket=r.ticket and p.bezahlt_name=r.name,false),
      'abweichung',p.bezahlt_ticket is not null and (p.bezahlt_ticket<>r.ticket or p.bezahlt_name<>r.name),
      'wuensche',coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'team',w.team,'status',w.entscheidung)
        order by w.team) from wb_team.wuensche w where w.pass=p.id),'[]')
    ) order by lower(r.name),p.id) from public.rsvps r join wb_team.paesse p on r.voter_id=p.voter),'[]'),
    'links',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',kuerzel,'meins',von=nutzer,
       'pass',pass,'benutzt',eingeloest is not null,'abgelaufen',erstellt <= now() - interval '90 days')
       order by erstellt desc) from wb_team.einladungen),'[]')
  );
end;
$$;

create function public.wb_gast(geraet uuid default null, aktion text default 'stand', bereich text default null, code uuid default null)
returns jsonb language sql security invoker set search_path = ''
as $$ select wb_team.gast(geraet,aktion,bereich,code) $$;
create function public.wb_orga(aktion text default 'stand', ziel uuid default null, wert text default null, vorher text default null)
returns jsonb language sql security invoker set search_path = ''
as $$ select wb_team.leitung(aktion,ziel,wert,vorher) $$;

revoke all on function wb_team.gast(uuid,text,text,uuid),public.wb_gast(uuid,text,text,uuid),
  wb_team.leitung(text,uuid,text,text),public.wb_orga(text,uuid,text,text) from public,anon,authenticated;
grant execute on function wb_team.gast(uuid,text,text,uuid),public.wb_gast(uuid,text,text,uuid) to anon;
grant execute on function wb_team.leitung(text,uuid,text,text),public.wb_orga(text,uuid,text,text) to authenticated;
