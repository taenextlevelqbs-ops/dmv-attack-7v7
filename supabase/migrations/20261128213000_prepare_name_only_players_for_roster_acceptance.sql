alter table public.tryout_submissions alter column date_of_birth drop not null;
alter table public.tryout_submissions add constraint tryout_dob_required_for_registration
  check (date_of_birth is not null or (referral_source is not distinct from 'Staff Draft Add'));
alter table public.tryout_draft_guests add column official_submission_id uuid references public.tryout_submissions(id) on delete set null;

create function public.prepare_draft_guest_acceptance(p_guest_id uuid, p_team_id uuid, p_staff_id uuid)
returns uuid language plpgsql set search_path = '' as $$
declare
  guest public.tryout_draft_guests%rowtype;
  team public.teams%rowtype;
  submission_id uuid;
  matching_ids uuid[];
  family_id uuid;
  athlete_id uuid;
  email text;
  first_name text;
  last_name text;
begin
  select * into guest from public.tryout_draft_guests where id=p_guest_id for update;
  if not found then raise exception 'Draft player was not found.' using errcode='P0001'; end if;
  select * into team from public.teams where id=p_team_id and active and season='2027';
  if not found then raise exception 'Choose an active 2027 team.' using errcode='P0001'; end if;
  email := lower(btrim(guest.parent_email));
  if email is null or length(email)>254 or email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Save a valid parent email before accepting this player.' using errcode='P0001';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(email, 0));
  submission_id := guest.official_submission_id;
  if submission_id is null then
    select array_agg(s.id) into matching_ids from public.tryout_submissions s
    where lower(btrim(s.parent_email))=email
      and lower(regexp_replace(btrim(concat_ws(' ',s.athlete_first_name,s.athlete_last_name)), '[[:space:]]+', ' ', 'g'))
        = lower(regexp_replace(btrim(guest.name), '[[:space:]]+', ' ', 'g'));
    if cardinality(matching_ids)>1 then
      raise exception 'More than one registration matches this player. Open Teams & Rosters from the correct registration.' using errcode='P0001';
    end if;
    submission_id := matching_ids[1];
  end if;

  if submission_id is null then
    first_name := split_part(btrim(guest.name),' ',1);
    last_name := ltrim(substr(btrim(guest.name),length(first_name)+1));
    if last_name='' then
      raise exception 'The draft entry needs a first and last name before acceptance.' using errcode='P0001';
    end if;

    select f.id into family_id from public.families f where lower(btrim(f.primary_email))=email order by f.id limit 1;
    if family_id is null then
      insert into public.families (family_name,primary_email) values (last_name || ' Family',email)
      returning id into family_id;
    end if;
    insert into public.athletes (family_id,first_name,last_name,age_group)
      values (family_id,first_name,last_name,team.age_group) returning id into athlete_id;
    insert into public.tryout_submissions
      (tryout_id,athlete_first_name,athlete_last_name,age_group,school,primary_position,parent_guardian_name,
       parent_email,parent_phone,emergency_contact_name,emergency_contact_phone,headshot_path,
       referral_source,linked_family_id,linked_athlete_id,status)
      values ('DIRECT-' || upper(replace(p_guest_id::text,'-','')),first_name,last_name,team.age_group,'','','',
        email,'','','','','Staff Draft Add',family_id,athlete_id,'OFFERED')
      returning id into submission_id;
  elsif not exists (select 1 from public.tryout_submissions s where s.id=submission_id and lower(btrim(s.parent_email))=email) then
    raise exception 'The parent email differs from the linked registration. Review the family’s email in Tryouts before continuing.' using errcode='P0001';
  end if;

  insert into public.roster_assignments (tryout_submission_id,team_id,roster_status,offered_at,created_by)
    values (submission_id,p_team_id,'OFFERED',now(),p_staff_id)
    on conflict (tryout_submission_id,team_id) do nothing;
  if guest.official_submission_id is distinct from submission_id then
    update public.tryout_draft_guests set official_submission_id=submission_id where id=p_guest_id;
  end if;
  return submission_id;
end;
$$;
revoke all on function public.prepare_draft_guest_acceptance(uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.prepare_draft_guest_acceptance(uuid,uuid,uuid) to service_role;
grant update (official_submission_id) on public.tryout_draft_guests to service_role;
