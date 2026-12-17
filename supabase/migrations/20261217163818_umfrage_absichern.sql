-- Nach mehrfachwahl.sql. Vorhandene Stimmen bleiben unverändert.
-- Auch eine leere Auswahl braucht einen Stand, sonst könnte ein verspäteter
-- Netzversuch eine inzwischen zurückgezogene Stimme wiederherstellen.
create table wb_team.wahlstand (
  geraet uuid not null,
  frage text not null check (frage in ('sound','motto','termin')),
  revision bigint not null check (revision between 1 and 9007199254740991),
  primary key (geraet,frage)
);
alter table wb_team.wahlstand enable row level security;
revoke all on wb_team.wahlstand from public, anon, authenticated;

create function wb_team.optionen(frage text) returns setof text
language sql stable set search_path='' as $$
  select unnest(array['hardcore','hardgroove','hardtechno','hardstyle',
                      'uptempo','techhouse','dnb','goa']) where frage='sound'
  union all
  select to_char(date '2027-06-04'+7*i,'YYYY-MM-DD')
  from generate_series(0,12) as t(i) where frage='termin'
  union all
  select id::text from wb_team.mottos where frage='motto'
$$;
revoke all on function wb_team.optionen(text) from public,anon,authenticated;

create function wb_team.stimme(p_poll text,p_voter uuid,p_options text[],p_revision bigint)
returns void language plpgsql security definer set search_path='' as $$
declare
  auswahl text[];
  letzter bigint;
  datum text;
begin
  if p_voter is null or p_poll is null or p_options is null or
     cardinality(p_options)>500 or array_ndims(p_options)>1 or
     exists(select from unnest(p_options) k where k is null or length(k)>36) or
     (p_revision is not null and p_revision not between 1 and 9007199254740991)
    then raise sqlstate 'PT400' using message='Ungültige Stimme'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_voter::text,2));
  -- Einziger technischer Schreibtest des bestehenden keepalive-Workflows.
  if p_poll='keepalive' and p_voter='00000000-0000-4000-8000-00000000a11e'
     and p_revision is null and p_options in (array['ping'],array[]::text[]) then
    auswahl := p_options;
  else
    if p_poll not in ('sound','termin','motto') then
      raise sqlstate 'PT400' using message='Unbekannte Umfrage';
    end if;
    select revision into letzter from wb_team.wahlstand where geraet=p_voter and frage=p_poll;
    if letzter is not null and (p_revision is null or p_revision<letzter) then
      raise sqlstate 'PT409' using message='Neuere Auswahl vorhanden';
    end if;
    if p_poll='termin' then
      select inhalt->0->>'datum' into datum from wb_team.redaktion where bereich='festival' for share;
      if coalesce(datum,'')<>'' then
        raise sqlstate 'PT410' using message='Termin steht fest';
      end if;
    end if;
    if p_poll='motto' then
      if exists(select from unnest(p_options) k where k !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$') then
        raise sqlstate 'PT400' using message='Ungültiges Motto';
      end if;
      auswahl := array(select id::text from wb_team.mottos where id::text=any(p_options) for key share);
      -- Die neue Seite sendet immer die gesamte Wahl. Sind alle neuen
      -- Favoriten weg, bleibt auch die Abwahl der früheren Favoriten gültig.
      if p_revision is null and cardinality(p_options)>0 and cardinality(auswahl)=0 then
        raise sqlstate 'PT410' using message='Motto entfernt';
      end if;
    else
      if exists(select unnest(p_options) except select * from wb_team.optionen(p_poll)) then
        if p_poll='termin' then raise sqlstate 'PT400' using message='Ungültiges Wochenende'; end if;
        raise sqlstate 'PT400' using message='Ungültiger Musikstil';
      end if;
      auswahl := array(select distinct unnest(p_options));
    end if;
    if p_revision=letzter then
      if array(select unnest(auswahl) order by 1) <> array(
        select option_key from public.votes where poll_id=p_poll and voter_id=p_voter
          and option_key in (select * from wb_team.optionen(p_poll)) order by option_key
      ) then
        raise sqlstate 'PT409' using message='Auswahlkonflikt';
      end if;
      return;
    end if;
    if p_revision is not null then
      insert into wb_team.wahlstand values(p_voter,p_poll,p_revision)
        on conflict(geraet,frage) do update set revision=excluded.revision;
    end if;
  end if;

  delete from public.votes where poll_id=p_poll and voter_id=p_voter and not (option_key=any(auswahl))
    and (p_poll='keepalive' or option_key in (select * from wb_team.optionen(p_poll)));
  insert into public.votes(poll_id,option_key,voter_id)
    select p_poll,unnest(auswahl),p_voter on conflict(poll_id,option_key,voter_id) do nothing;
end;
$$;

-- Die alte Signatur bleibt für bereits geladene Seiten erhalten.
create or replace function public.cast_vote(p_poll text,p_voter uuid,p_options text[])
returns void language sql security invoker set search_path='' as $$
  select wb_team.stimme(p_poll,p_voter,p_options,null)
$$;
create function public.wb_vote(p_poll text,p_voter uuid,p_options text[],p_revision bigint)
returns void language sql security invoker set search_path='' as $$
  select wb_team.stimme(p_poll,p_voter,p_options,coalesce(p_revision,0))
$$;

-- Nur aktuell wählbare Antworten gehören in Zähler UND Nenner.
create function wb_team.auszaehlung()
returns table(poll_id text,option_key text,anzahl bigint,waehler bigint)
language sql stable security definer set search_path='' as $$
  with aktuell as (
    select v.poll_id,v.option_key,v.voter_id
      from unnest(array['sound','motto','termin']) f(frage)
      cross join lateral wb_team.optionen(f.frage) o(wert)
      join public.votes v on v.poll_id=f.frage and v.option_key=o.wert
  ), basis as (
    select poll_id,count(distinct voter_id) as n from aktuell group by poll_id
  )
  select a.poll_id,a.option_key,count(*),b.n from aktuell a join basis b using(poll_id)
  group by a.poll_id,a.option_key,b.n
$$;
create or replace function public.poll_results()
returns table(poll_id text,option_key text,anzahl bigint,waehler bigint)
language sql stable security invoker set search_path='' as $$ select * from wb_team.auszaehlung() $$;

revoke all on function wb_team.stimme(text,uuid,text[],bigint),public.cast_vote(text,uuid,text[]),
  public.wb_vote(text,uuid,text[],bigint),wb_team.auszaehlung(),public.poll_results()
  from public,anon,authenticated;
grant execute on function wb_team.stimme(text,uuid,text[],bigint),public.cast_vote(text,uuid,text[]),
  public.wb_vote(text,uuid,text[],bigint),wb_team.auszaehlung(),public.poll_results()
  to anon,authenticated;
