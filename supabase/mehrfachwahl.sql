-- Nach mottos.sql. Eine Auswahl ersetzt nur die bisherige Auswahl desselben Geräts.
create or replace function public.cast_vote(p_poll text,p_voter uuid,p_options text[])
returns void language plpgsql security definer set search_path='' as $$
declare
  auswahl text[] := p_options;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_voter::text,2));
  if p_poll='motto' and cardinality(p_options)>0 then
    -- Zwischenzeitlich entfernte Vorschläge dürfen andere Häkchen nicht löschen.
    auswahl := array(select id::text from wb_team.mottos
                     where id::text=any(p_options) for key share);
    if cardinality(auswahl)=0 then
      raise sqlstate 'PT410' using message='Motto entfernt';
    end if;
  elsif p_poll='termin' then
    if cardinality(p_options)>13 or exists (
      select from unnest(p_options) as w(freitag)
      where freitag is null or freitag not in (
        select to_char(date '2027-06-04'+7*i,'YYYY-MM-DD') from generate_series(0,12) as t(i)
      )
    ) then raise exception 'Ungültiges Wochenende'; end if;
  elsif cardinality(p_options)>12 then
    raise exception 'zu viele Optionen';
  end if;
  delete from public.votes where poll_id=p_poll and voter_id=p_voter;
  insert into public.votes(poll_id,option_key,voter_id)
    select distinct p_poll,unnest(auswahl),p_voter;
end;
$$;
