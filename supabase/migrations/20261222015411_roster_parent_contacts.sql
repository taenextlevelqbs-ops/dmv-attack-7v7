create table public.roster_parent_contacts (
 registration_id uuid not null references public.tryout_submissions(id) on delete cascade,
 email text not null check (email=lower(trim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
 contact_name text,
 relationship text,
 created_at timestamptz not null default now(),
 primary key (registration_id,email)
);
alter table public.roster_parent_contacts enable row level security;
revoke all on public.roster_parent_contacts from public, anon, authenticated;
grant select, insert, update, delete on public.roster_parent_contacts to service_role;
