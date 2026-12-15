-- Nach finanzen.sql. Alte Abstimmungen bleiben als Historie erhalten.
create table wb_team.mottos (
  id uuid primary key default gen_random_uuid(),
  titel text not null check (char_length(titel) between 1 and 70),
  geraet uuid,
  erstellt timestamptz not null default now()
);
create unique index motto_titel on wb_team.mottos (lower(titel));
alter table wb_team.mottos enable row level security;
revoke all on wb_team.mottos from public, anon, authenticated;

create function wb_team.mottos_liste() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('key',id,'label',titel) order by erstellt,id),'[]')
  from wb_team.mottos
$$;
create function public.wb_mottos() returns jsonb
language sql stable security invoker set search_path='' as $$ select wb_team.mottos_liste() $$;

create function wb_team.vorschlag(idee text, geraet_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare
  name_neu text := btrim(regexp_replace(idee,'[[:space:]]+',' ','g'));
begin
  if name_neu is null or char_length(name_neu) not between 1 and 70 then
    raise exception 'Motto prüfen';
  end if;
  if geraet_id is null then
    perform wb_team.leitung('stand',null,null,null);
  else
    perform pg_advisory_xact_lock(hashtextextended(geraet_id::text,1));
    if (select count(*) from wb_team.mottos where geraet=geraet_id) >= 3 then
      raise sqlstate 'PT429' using message='Drei Vorschläge pro Gerät';
    end if;
  end if;
  insert into wb_team.mottos(titel,geraet) values(name_neu,geraet_id);
end;
$$;
create function public.wb_vorschlag(idee text, geraet_id uuid) returns void
language sql security invoker set search_path='' as $$ select wb_team.vorschlag(idee,geraet_id) $$;

create function wb_team.motto_entfernen(ziel uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform wb_team.leitung('stand',null,null,null);
  delete from wb_team.mottos where id=ziel;
  delete from public.votes where poll_id='motto' and option_key=ziel::text;
end;
$$;
create function public.wb_motto_entfernen(ziel uuid) returns void
language sql security invoker set search_path='' as $$ select wb_team.motto_entfernen(ziel) $$;

revoke all on function wb_team.mottos_liste(), public.wb_mottos(),
  wb_team.vorschlag(text,uuid),public.wb_vorschlag(text,uuid),
  wb_team.motto_entfernen(uuid),public.wb_motto_entfernen(uuid) from public,anon,authenticated;
grant execute on function wb_team.mottos_liste(), public.wb_mottos(),
  wb_team.vorschlag(text,uuid),public.wb_vorschlag(text,uuid) to anon,authenticated;
grant execute on function wb_team.motto_entfernen(uuid),public.wb_motto_entfernen(uuid) to authenticated;

create or replace function public.cast_vote(p_poll text,p_voter uuid,p_options text[])
returns void language plpgsql security definer set search_path='' as $$
begin
  if cardinality(p_options)>12 then raise exception 'zu viele Optionen'; end if;
  if p_poll='motto' then
    perform pg_advisory_xact_lock(hashtextextended(p_voter::text,2));
    if cardinality(p_options)>0 then
      if cardinality(p_options)<>1 then raise exception 'Nur ein Motto'; end if;
      perform 1 from wb_team.mottos where id::text=p_options[1] for key share;
      if not found then raise sqlstate 'PT410' using message='Motto entfernt'; end if;
    end if;
  end if;
  delete from public.votes where poll_id=p_poll and voter_id=p_voter;
  insert into public.votes(poll_id,option_key,voter_id)
    select p_poll,unnest(p_options),p_voter;
end;
$$;
