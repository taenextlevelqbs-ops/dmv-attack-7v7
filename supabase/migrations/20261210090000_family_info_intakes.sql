create table if not exists public.family_info_intakes (
  id uuid primary key default gen_random_uuid(),
  athlete_first_name text not null check (char_length(athlete_first_name) between 1 and 60),
  athlete_last_name text not null check (char_length(athlete_last_name) between 1 and 60),
  contact_email text not null check (char_length(contact_email) between 3 and 254),
  date_of_birth date not null,
  age_group text not null check (age_group in ('12U','13U','14U','15U','18U')),
  jersey_choices smallint[] not null check (
    cardinality(jersey_choices) = 3 and
    jersey_choices[1] between 0 and 99 and
    jersey_choices[2] between 0 and 99 and
    jersey_choices[3] between 0 and 99 and
    jersey_choices[1] <> jersey_choices[2] and
    jersey_choices[1] <> jersey_choices[3] and
    jersey_choices[2] <> jersey_choices[3]
  ),
  jersey_size text not null check (jersey_size in ('YXS','YS','YM','YL','YXL','AS','AM','AL','AXL','A2XL','A3XL','A4XL')),
  review_status text not null default 'pending' check (review_status in ('pending','confirmed','needs_follow_up')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id)
);

create index if not exists family_info_intakes_created_idx on public.family_info_intakes (created_at desc);
create index if not exists family_info_intakes_pending_idx on public.family_info_intakes (review_status, created_at desc);

alter table public.family_info_intakes enable row level security;
revoke all on public.family_info_intakes from anon, authenticated;
grant all on public.family_info_intakes to service_role;
